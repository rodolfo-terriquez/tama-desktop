//! Installer for a fixed, reviewed set of local speech.cpp builds. The webview
//! supplies neither paths nor URLs. A failed attempt never changes discovery.
use crate::irodori_runtime::{collect, Runtime, MODEL};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::Path,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tempfile::{NamedTempFile, TempDir};
use tokio::sync::watch;

const DISK: &str = "Cannot save Irodori. Check folder permissions and allow 2.2 GB of free space.";
const INVALID: &str = "Irodori download failed verification. Please retry.";
const NETWORK: &str = "Download failed. Check your internet connection and retry.";
const TEST_FAILED: &str =
    "The local speech test failed. Check platform support, drivers and libraries.";
const CANCELLED: &str = "Installation cancelled.";
const UNSUPPORTED: &str = "Automatic Irodori installation is unavailable for this platform.";

struct Artifact {
    url: &'static str,
    size: u64,
    sha256: &'static str,
}
// SHA256SUMS from nyosegawa/speech.cpp v0.19.0 and the model's Git LFS OID.
const WEIGHTS: Artifact = Artifact {
    url: "https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/resolve/555e378bc9b97d75ea17888bfc2c03dcd256d479/Irodori-TTS-1.3B-PDD-4step-v5-Q8_0.gguf",
    size: 1_759_757_216,
    sha256: "33b87bec3b9bcc7d777b7ecdaebd2b987584883098e119949f9aaf40cb3ad25d"
};

struct Bundle {
    archive: Artifact,
    files: &'static [&'static str],
}
fn platform(os: &str, arch: &str) -> Option<Bundle> {
    let (url, size, sha256, files): (_, _, _, &'static [&'static str]) = match (os, arch) {
        ("macos", "aarch64") => (
            "https://github.com/nyosegawa/speech.cpp/releases/download/v0.19.0/speech-0.19.0-macos-arm64-metal.zip",
            6_811_285,
            "f5d769da192f0fdc99ae6e9d671ce235ba21348f9728238b32955aa16ccb9e20",
            &[
                "speech",
                "libspeech.4.dylib",
            ],
        ),
        ("linux", "x86_64") => (
            "https://github.com/nyosegawa/speech.cpp/releases/download/v0.19.0/speech-0.19.0-linux-x64-cpu.zip",
            7_157_039,
            "192bd0e342ead8b83df713b30421ef0566b317293d0891fa73ebf007734fb7c2",
            &[
                "speech",
                "libspeech.so.4",
            ],
        ),
        ("windows", "x86_64") => (
            "https://github.com/nyosegawa/speech.cpp/releases/download/v0.19.0/speech-0.19.0-windows-x64-vulkan.zip",
            21_048_629,
            "b9f5b6f25525c8cf1573e786a306d90568cae4e5e4518726a5474e55705f358b",
            &[
                "speech.exe",
                "speech.dll",
                "ggml.dll",
                "ggml-base.dll",
                "ggml-vulkan.dll",
                "ggml-cpu-alderlake.dll",
                "ggml-cpu-cannonlake.dll",
                "ggml-cpu-cascadelake.dll",
                "ggml-cpu-haswell.dll",
                "ggml-cpu-icelake.dll",
                "ggml-cpu-sandybridge.dll",
                "ggml-cpu-skylakex.dll",
                "ggml-cpu-sse42.dll",
                "ggml-cpu-x64.dll",
            ],
        ),
        _ => return None,
    };
    Some(Bundle {
        archive: Artifact { url, size, sha256 },
        files,
    })
}
fn native() -> Option<Bundle> {
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    if !(std::is_x86_feature_detected!("avx2")
        && std::is_x86_feature_detected!("fma")
        && std::is_x86_feature_detected!("f16c"))
    {
        return None;
    }
    platform(std::env::consts::OS, std::env::consts::ARCH)
}

#[derive(Clone, serde::Serialize)]
struct Progress {
    phase: &'static str,
    received: u64,
    total: u64,
}

impl Artifact {
    fn verify(&self, count: u64, hash: Sha256) -> Result<(), String> {
        if count != self.size || format!("{:x}", hash.finalize()) != self.sha256 {
            return Err(INVALID.into());
        }
        Ok(())
    }
    async fn download(
        &self,
        client: &reqwest::Client,
        path: &Path,
        phase: &'static str,
        notify: &impl Fn(Progress),
    ) -> Result<(), String> {
        let progress = |received| {
            notify(Progress {
                phase,
                received,
                total: self.size,
            })
        };
        progress(0);
        let mut response = client
            .get(self.url)
            .send()
            .await
            .and_then(|r| r.error_for_status())
            .map_err(|_| NETWORK)?;
        if response.content_length().is_some_and(|n| n != self.size) {
            return Err(INVALID.into());
        }
        let mut file =
            io::BufWriter::with_capacity(256 * 1024, File::create_new(path).map_err(|_| DISK)?);
        let mut hash = Sha256::new();
        let mut count = 0;
        let mut last = Instant::now();
        while let Some(chunk) = response.chunk().await.map_err(|_| NETWORK)? {
            count += chunk.len() as u64;
            if count > self.size {
                return Err(INVALID.into());
            }
            hash.update(&chunk);
            file.write_all(&chunk).map_err(|_| DISK)?;
            if last.elapsed() >= Duration::from_millis(120) {
                progress(count);
                last = Instant::now();
            }
        }
        file.flush().map_err(|_| DISK)?;
        file.get_ref().sync_all().map_err(|_| DISK)?;
        progress(count);
        self.verify(count, hash)
    }
}

// Only write fixed ASCII leaf names. Never unpack archive paths, links or
// metadata, including the unversioned library symlinks in the Unix archives.
fn unpack(archive: &Path, folder: &Path, files: &[&str]) -> Result<(), String> {
    let mut zip =
        zip::ZipArchive::new(File::open(archive).map_err(|_| DISK)?).map_err(|_| INVALID)?;
    let mut remaining = 256 * 1024 * 1024u64;
    for name in files {
        let mut entry = zip.by_name(name).map_err(|_| INVALID)?;
        let size = entry.size();
        if !entry.is_file() || entry.is_symlink() || size == 0 || size > remaining {
            return Err(INVALID.into());
        }
        remaining -= size;
        let output = folder.join(name);
        let mut file = File::create_new(&output).map_err(|_| DISK)?;
        if io::copy(&mut entry.by_ref().take(size + 1), &mut file).map_err(|_| DISK)? != size {
            return Err(INVALID.into());
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            file.set_permissions(fs::Permissions::from_mode(if *name == "speech" {
                0o700
            } else {
                0o600
            }))
            .map_err(|_| DISK)?;
        }
    }
    Ok(())
}

pub(crate) fn register(data: &Path, folder: &Path) -> Result<(), String> {
    fs::create_dir_all(data).map_err(|_| DISK)?;
    let mut file = NamedTempFile::new_in(data).map_err(|_| DISK)?;
    serde_json::to_writer(&mut file, folder).map_err(|_| DISK)?;
    file.as_file().sync_all().map_err(|_| DISK)?;
    file.persist(data.join("irodori-folder.json"))
        .map_err(|_| DISK)?;
    Ok(())
}

async fn prepare(data: &Path, notify: &impl Fn(Progress)) -> Result<TempDir, String> {
    let bundle = native().ok_or(UNSUPPORTED)?;
    let engines = data.join("engines");
    fs::create_dir_all(&engines).map_err(|_| DISK)?;
    if fs2::available_space(&engines).map_err(|_| DISK)? < 2_200_000_000 {
        return Err(DISK.into());
    }
    let mut builder = tempfile::Builder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(fs::Permissions::from_mode(0o700));
    }
    let stage = builder
        .prefix("irodori-")
        .tempdir_in(&engines)
        .map_err(|_| DISK)?;
    let root = stage.path();
    let archive = root.join("speech.zip");
    let client = reqwest::Client::builder()
        .https_only(true)
        .user_agent("Tama-Desktop")
        .connect_timeout(Duration::from_secs(30))
        .read_timeout(Duration::from_secs(90))
        .build()
        .map_err(|_| NETWORK)?;
    bundle
        .archive
        .download(&client, &archive, "runtime", notify)
        .await?;
    unpack(&archive, root, bundle.files)?;
    fs::remove_file(archive).map_err(|_| DISK)?;
    let models = root.join("models");
    fs::create_dir(&models).map_err(|_| DISK)?;
    WEIGHTS
        .download(&client, &models.join(MODEL), "model", notify)
        .await?;
    notify(Progress {
        phase: "verify",
        received: 0,
        total: 0,
    });
    Ok(stage)
}

async fn test_voice(root: &Path, cancel: &mut watch::Receiver<bool>) -> Result<(), String> {
    let runtime = Runtime::find(root, cfg!(windows))?;
    if !runtime.model_ready() {
        return Err(INVALID.into());
    }
    let child = runtime.command(1.0)?.spawn().map_err(|_| TEST_FAILED)?;
    let job = Arc::new(Mutex::new(child));
    let probe = job.clone();
    let mut task = tokio::task::spawn_blocking(move || collect(probe, "こんにちは。".into()));
    let result = tokio::select! {
        biased;
        _ = cancel.changed() => {
            let _ = job.lock().unwrap().kill();
            let _ = task.await;
            return Err(CANCELLED.into());
        }
        result = &mut task => result,
    };
    let audio = result.map_err(|_| TEST_FAILED)?.map_err(|_| TEST_FAILED)?;
    if audio.len() < 4844
        || !audio[44..]
            .chunks_exact(2)
            .any(|s| i16::from_le_bytes([s[0], s[1]]).unsigned_abs() > 50)
    {
        return Err(TEST_FAILED.into());
    }
    Ok(())
}

#[derive(Default)]
pub struct Installer(Mutex<Option<watch::Sender<bool>>>);

impl Installer {
    pub fn cancel(&self) {
        if let Some(active) = self.0.lock().unwrap().as_ref() {
            let _ = active.send(true);
        }
    }
    async fn install(&self, data: &Path, notify: impl Fn(Progress)) -> Result<(), String> {
        let (sender, mut stop) = watch::channel(false);
        {
            let mut active = self.0.lock().unwrap();
            if active.is_some() {
                return Err("Installation already in progress.".into());
            }
            *active = Some(sender);
        }
        let result = async {
            let stage = tokio::select! {
                biased;
                _ = stop.changed() => return Err(CANCELLED.to_string()),
                stage = prepare(data, &notify) => stage?,
            };
            notify(Progress {
                phase: "test",
                received: 0,
                total: 0,
            });
            test_voice(stage.path(), &mut stop).await?;
            Ok(stage)
        }
        .await;
        let mut active = self.0.lock().unwrap();
        active.take();
        if *stop.borrow() {
            return Err(CANCELLED.into());
        }
        let stage = result?;
        register(data, stage.path())?;
        let _ = stage.keep();
        Ok(())
    }
}

#[tauri::command]
pub fn irodori_install_supported() -> bool {
    native().is_some()
}
#[tauri::command]
pub fn cancel_irodori_install(installer: State<'_, Installer>) {
    installer.cancel()
}
#[tauri::command]
pub async fn install_irodori(
    app: AppHandle,
    installer: State<'_, Installer>,
) -> Result<(), String> {
    let data = app.path().app_data_dir().map_err(|_| DISK)?;
    installer
        .install(&data, |event| {
            let _ = app.emit("irodori-install", event);
        })
        .await
}
#[cfg(test)]
mod tests {
    use super::*;
    use zip::write::SimpleFileOptions;

    #[test]
    fn modified_or_incomplete_downloads_are_rejected() {
        let item = Artifact {
            url: "https://example.invalid/",
            size: 3,
            sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        };
        let good = Sha256::new().chain_update(b"abc");
        assert!(item.verify(2, good.clone()).is_err());
        assert!(item.verify(3, Sha256::new().chain_update(b"abd")).is_err());
        assert!(item.verify(3, good).is_ok());
    }

    #[test]
    fn extracts_only_pinned_files_and_rejects_missing_files_or_links() {
        let temp = tempfile::tempdir().unwrap();
        for (os, arch) in [
            ("macos", "aarch64"),
            ("linux", "x86_64"),
            ("windows", "x86_64"),
        ] {
            let bundle = platform(os, arch).unwrap();
            let root = temp.path().join(format!("{} 日本語", os));
            fs::create_dir(&root).unwrap();
            let path = root.join("fixture.zip");
            let mut zip = zip::ZipWriter::new(File::create_new(&path).unwrap());
            for name in bundle
                .files
                .iter()
                .copied()
                .chain(["../escape", "extra.dll"])
            {
                zip.start_file(name, SimpleFileOptions::default()).unwrap();
                zip.write_all(b"fixture").unwrap();
            }
            zip.add_symlink("alias", "../escape", SimpleFileOptions::default())
                .unwrap();
            zip.finish().unwrap();
            unpack(&path, &root, bundle.files).unwrap();
            for name in bundle.files {
                assert!(root.join(name).is_file());
            }
            assert!(!temp.path().join("escape").exists());
            assert!(!root.join("extra.dll").exists());
            assert!(unpack(&path, &root, &["alias"]).is_err());
            assert!(unpack(&path, &root, &["missing"]).is_err());
            assert!(unpack(&path, &root, bundle.files).is_err());
        }
        assert!(platform("windows", "aarch64").is_none());
        assert!(platform("macos", "x86_64").is_none());
    }

    #[tokio::test]
    async fn failed_or_duplicate_install_preserves_previous_choice() {
        let temp = tempfile::tempdir().unwrap();
        let data = temp.path();
        let old = data.join("existing");
        register(data, &old).unwrap();
        let installer = Installer::default();
        let (tx, _rx) = watch::channel(false);
        *installer.0.lock().unwrap() = Some(tx);
        assert!(installer.install(data, |_| {}).await.is_err());
        installer.0.lock().unwrap().take();
        fs::write(data.join("engines"), b"unrelated").unwrap();
        assert!(installer.install(data, |_| {}).await.is_err());
        assert_eq!(fs::read(data.join("engines")).unwrap(), b"unrelated");
        let saved = || {
            serde_json::from_slice::<std::path::PathBuf>(
                &fs::read(data.join("irodori-folder.json")).unwrap(),
            )
            .unwrap()
        };
        assert_eq!(saved(), old);
        register(data, &data.join("new")).unwrap();
        assert_eq!(saved(), data.join("new"));
    }

    #[tokio::test]
    #[ignore = "Downloads verified public binaries and weights into a temporary profile"]
    async fn real_install() {
        let temp = tempfile::tempdir().unwrap();
        let data = temp.path().join("Profile 日本語");
        let installer = Installer::default();
        let progress = |e: Progress| {
            if e.received == 0 || e.received == e.total {
                eprintln!("{} {}/{}", e.phase, e.received, e.total)
            }
        };
        let previous = data.join("previous voice");
        register(&data, &previous).unwrap();
        let config = data.join("irodori-folder.json");
        let saved =
            || serde_json::from_slice::<std::path::PathBuf>(&fs::read(&config).unwrap()).unwrap();
        let cancelled = installer
            .install(&data, |e| {
                progress(e.clone());
                if e.phase == "model" && e.received > 0 {
                    installer.cancel();
                }
            })
            .await;
        assert_eq!(cancelled.unwrap_err(), CANCELLED);
        assert_eq!(saved(), previous);
        assert_eq!(fs::read_dir(data.join("engines")).unwrap().count(), 0);
        eprintln!("Cancellation preserved original path, staging empty");
        installer.install(&data, progress).await.unwrap();
        assert!(saved().starts_with(data.join("engines")));
        assert!(Runtime::find(&saved(), cfg!(windows))
            .unwrap()
            .model_ready());
        eprintln!("Silent synthesis passed. New folder registered.");
    }
}
