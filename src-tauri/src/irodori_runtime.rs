use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

pub(crate) const MODEL: &str = "Irodori-TTS-1.3B-PDD-4step-v5-Q8_0.gguf";
pub(crate) const MISSING: &str =
    "Choose the folder containing speech.cpp and the Irodori v5 PDD4 model.";
pub(crate) const FAILED: &str = "Check the local speech.cpp runtime, libraries and Irodori model.";
const MAX_WAV: u64 = 24 * 1024 * 1024;
pub(crate) struct Runtime {
    executable: PathBuf,
    model: PathBuf,
}

impl Runtime {
    // Do not choose an unfinished download as the first-run voice.
    pub(crate) fn model_ready(&self) -> bool {
        let Ok(mut file) = fs::File::open(&self.model) else {
            return false;
        };
        let mut header = [0_u8; 4];
        file.metadata().is_ok_and(|m| m.len() >= 1_759_757_216)
            && file.read_exact(&mut header).is_ok()
            && &header == b"GGUF"
    }

    pub(crate) fn find(root: &Path, windows: bool) -> Result<Self, String> {
        let name = if windows { "speech.exe" } else { "speech" };
        let executable = [root.join(name), root.join("bin").join(name)]
            .into_iter()
            .find(|p| p.is_file())
            .ok_or(MISSING)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if fs::metadata(&executable)
                .map_err(|_| MISSING)?
                .permissions()
                .mode()
                & 0o111
                == 0
            {
                return Err(MISSING.into());
            }
        }
        let model = [root.join("models").join(MODEL), root.join(MODEL)]
            .into_iter()
            .find(|p| p.is_file())
            .ok_or(MISSING)?;
        Ok(Self { executable, model })
    }
    pub(crate) fn command(&self, rate: f64) -> Result<Command, String> {
        if !(0.5..=2.0).contains(&rate) {
            return Err("Invalid speech speed.".into());
        }
        let mut cmd = Command::new(&self.executable);
        cmd.current_dir(self.executable.parent().ok_or(MISSING)?)
            .arg("tts")
            .arg(&self.model)
            .args([
                "--voice",
                "none",
                "--voice-caption",
                "明るく元気な若い女性",
                "--codec-decoder",
                "w384-48k",
                "--device",
                "auto",
                "--seed",
                "42",
                "--speed",
                &rate.to_string(),
                "-o",
                "-",
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        Ok(cmd)
    }
}

pub(crate) type Job = Arc<Mutex<Child>>;
fn wave(mut bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    // Replace the placeholder lengths written to a non-seekable pipe.
    if bytes.len() <= 44
        || bytes.len() as u64 > MAX_WAV
        || bytes.len() % 2 != 0
        || &bytes[..4] != b"RIFF"
        || &bytes[8..16] != b"WAVEfmt "
        || bytes[20..24] != [1, 0, 1, 0]
        || bytes[24..28] != 48000u32.to_le_bytes()
        || bytes[34..36] != [16, 0]
        || &bytes[36..40] != b"data"
    {
        return Err(FAILED.into());
    }
    let n = bytes.len() as u32;
    bytes[4..8].copy_from_slice(&(n - 8).to_le_bytes());
    bytes[40..44].copy_from_slice(&(n - 44).to_le_bytes());
    Ok(bytes)
}
pub(crate) fn collect(job: Job, text: String) -> Result<Vec<u8>, String> {
    let (mut input, output) = {
        let mut child = job.lock().unwrap();
        (child.stdin.take().unwrap(), child.stdout.take().unwrap())
    };
    let reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        output
            .take(MAX_WAV + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| FAILED)?;
        wave(bytes)
    });
    let sent = writeln!(input, "{}", text.replace(['\r', '\n'], " ")).is_ok();
    drop(input);
    let start = Instant::now();
    let success = loop {
        {
            let mut child = job.lock().unwrap();
            if let Ok(status) = child.try_wait() {
                if let Some(done) = status {
                    break done.success();
                }
                if sent && start.elapsed() < Duration::from_secs(29) {
                    drop(child);
                    thread::sleep(Duration::from_millis(10));
                    continue;
                }
            }
            let _ = child.kill();
            let _ = child.wait();
            break false;
        }
    };
    let audio = reader.join().map_err(|_| FAILED)?;
    if !success {
        return Err(FAILED.into());
    }
    audio
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn layouts_and_speed() {
        let root = std::env::temp_dir().join(format!("Tama 音声 {}", std::process::id()));
        fs::create_dir_all(root.join("models")).unwrap();
        for windows in [true, false] {
            let binary = root.join(if windows { "speech.exe" } else { "speech" });
            fs::write(&binary, b"fixture").unwrap();
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&binary, fs::Permissions::from_mode(0o700)).unwrap();
            }
            assert!(Runtime::find(&root, windows).is_err());
            fs::write(root.join("models").join(MODEL), b"fixture").unwrap();
            let rt = Runtime::find(&root, windows).unwrap();
            assert!(!rt.model_ready());
            let cmd = rt.command(0.8).unwrap();
            assert_eq!(cmd.get_program(), binary.as_os_str());
            let args: Vec<_> = cmd.get_args().collect();
            assert_eq!(args[1], root.join("models").join(MODEL).as_os_str());
            assert!(args.windows(2).any(|w| w[0] == "--speed" && w[1] == "0.8"));
            assert!(rt.command(f64::NAN).is_err());
            fs::remove_file(root.join("models").join(MODEL)).unwrap();
        }
        fs::remove_dir_all(root).unwrap();
        assert!(wave(vec![0; 48]).is_err());
    }

    #[test]
    fn child_can_be_interrupted_without_voice_hardware() {
        let child = Command::new(std::env::current_exe().unwrap())
            .args(["--ignored", "waiting_fixture"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let canceled = Arc::new(Mutex::new(child));
        canceled.lock().unwrap().kill().unwrap();
        assert!(collect(canceled.clone(), "fixture".into()).is_err());
        assert!(canceled.lock().unwrap().try_wait().unwrap().is_some());
    }

    #[test]
    #[ignore = "sleeping subprocess fixture"]
    fn waiting_fixture() {
        thread::sleep(Duration::from_secs(2));
    }

    #[test]
    #[ignore = "requires local speech.cpp and Irodori"]
    fn local_render_and_cancel() {
        let runtime = Runtime::find(
            Path::new(&std::env::var("TAMA_IRODORI_TEST_DIR").unwrap()),
            cfg!(windows),
        )
        .unwrap();
        assert!(runtime.model_ready());
        let render = |rate| Arc::new(Mutex::new(runtime.command(rate).unwrap().spawn().unwrap()));
        let sample = std::env::var("TAMA_IRODORI_TEST_TEXT").unwrap();
        let audio = collect(render(1.0), sample.clone()).unwrap();
        fs::write(std::env::var("TAMA_IRODORI_TEST_WAV").unwrap(), &audio).unwrap();
        assert!(collect(render(1.5), sample.clone()).unwrap().len() < audio.len());
        let canceled = render(1.0);
        canceled.lock().unwrap().kill().unwrap();
        assert!(collect(canceled, sample).is_err());
    }
}
