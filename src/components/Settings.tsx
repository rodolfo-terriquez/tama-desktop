import { useState, useEffect, useCallback, useMemo, useRef, type ChangeEvent, type ReactNode } from "react";
import { IrodoriSetup } from "@/components/IrodoriSetup";
import { useIrodoriInstall } from "@/services/irodori-install";
import { getVersion } from "@tauri-apps/api/app";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Toast } from "@/components/ui/toast";
import { useI18n } from "@/i18n";
import { OpenRouterPresets } from "@/components/OpenRouterPresets";
import { ChevronDown, Copy, RefreshCw, Trash2 } from "lucide-react";
import {
  getApiKey,
  setApiKey,
  clearApiKey,
  getLLMProvider,
  setLLMProvider,
  getOpenRouterApiKey,
  setOpenRouterApiKey,
  clearOpenRouterApiKey,
  getOpenRouterModel,
  DEFAULT_OPENROUTER_MODEL,
  setOpenRouterModel,
  getLocalBaseUrl,
  setLocalBaseUrl,
  getLocalModel,
  setLocalModel,
  getLocalApiKey,
  setLocalApiKey,
  listLocalModels,
  type LLMProvider as LLMProviderType,
} from "@/services/claude";
import {
  clearModelCompatibilityPreferences,
  getOpenRouterModelCapabilities,
  getReasoningPreference,
  isAutomaticModelRecoveryEnabled,
  setAutomaticModelRecoveryEnabled,
  setReasoningPreference,
  type OpenRouterModelCapabilities,
  type ReasoningPreference,
} from "@/services/model-compatibility";
import {
  getOpenAIApiKey,
  setOpenAIApiKey,
  clearOpenAIApiKey,
} from "@/services/openai";
import {
  type TTSEngineType,
  type VoiceOption,
  getEngine,
  getStoredEngineType,
  setStoredEngineType,
  getDefaultVoiceId,
  setDefaultVoiceId,
  getAllVoiceOptions,
  initializeTTS,
  speak,
} from "@/services/tts";
import {
  type TranscriptionEngine,
  getTranscriptionEngine,
  setTranscriptionEngine,
} from "@/services/transcription";
import {
  type VoiceInputMode,
  getVoiceInputMode,
  setVoiceInputMode,
} from "@/services/voice-input";
import {
  getWhisperModelStatus,
  loadWhisperModel,
  deleteWhisperModel,
  getWhisperDiagnostics,
  clearWhisperDiagnostics,
  type WhisperModelStatus,
  type DownloadProgress,
  type WhisperDiagnosticEntry,
} from "@/services/whisper-local";
import { VoicevoxControl } from "@/components/VoicevoxControl";
import { SBV2Control } from "@/components/SBV2Control";
import { ThirdPartyCreditsDialog } from "@/components/ThirdPartyCreditsDialog";
import { SpeechRateControl } from "@/components/conversation/SpeechRateControl";
import { getVoicevoxAttribution } from "@/services/credits";
import { clearAllData, getUserProfile, updateUserProfile } from "@/services/storage";
import { exportAccountBackup, restoreAccountBackupFromText } from "@/services/account";
import {
  checkForAppUpdatesManually,
  getAvailableAppUpdate,
  type AppUpdateCheckResult,
} from "@/services/updater";
import {
  type DisplayMode,
  getDisplayMode,
  setDisplayMode,
  getFontScale,
  setFontScale,
} from "@/services/display";
import { setApiOnboardingDismissed } from "@/services/app-config";
import type { JLPTLevel, ResponseLength } from "@/types";

const DISPLAY_MODE_OPTIONS: { value: DisplayMode; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

const FONT_SCALE_STEP = 10;

interface SpeakerGroup {
  speakerName: string;
  englishName: string;
  styles: VoiceOption[];
}

const SPEAKER_ENGLISH_NAMES: Record<string, string> = {
  "四国めたん": "Shikoku Metan",
  "ずんだもん": "Zundamon",
  "春日部つむぎ": "Kasukabe Tsumugi",
  "雨晴はう": "Amehare Hau",
  "波音リツ": "Namine Ritsu",
  "玄野武宏": "Kurono Takehiro",
  "白上虎太郎": "Shirakami Kotaro",
  "青山龍星": "Aoyama Ryusei",
  "冥鳴ひまり": "Meimei Himari",
  "九州そら": "Kyushu Sora",
  "もち子さん": "Mochiko-san",
  "剣崎雌雄": "Kenzaki Mesuo",
  "WhiteCUL": "WhiteCUL",
  "後鬼": "Goki",
  "No.7": "No.7",
  "ちび式じい": "Chibishiki Jii",
  "櫻歌ミコ": "Ohka Miko",
  "小夜/SAYO": "Sayo",
  "ナースロボ＿タイプＴ": "Nurse Robot Type T",
  "†聖騎士 紅桜†": "Holy Knight Benisakura",
  "雀松朱司": "Suzumatsu Akashi",
  "麒ヶ島宗麟": "Kigashima Sourin",
  "猫使アル": "Nekotsukai Aru",
  "猫使ビィ": "Nekotsukai Bii",
};

const STYLE_ENGLISH_NAMES: Record<string, string> = {
  "ノーマル": "Normal",
  "あまあま": "Sweet",
  "ツンツン": "Tsundere",
  "セクシー": "Sexy",
  "ささやき": "Whisper",
  "ヒソヒソ": "Hushed",
  "怒り": "Angry",
  "悲しみ": "Sad",
  "やさしい": "Gentle",
  "かなしい": "Sad",
  "びえーん": "Crying",
  "ヘロヘロ": "Exhausted",
  "なみだめ": "Teary",
};

const SELECT_CLASSNAME =
  "h-9 w-full appearance-none rounded-md border border-input bg-transparent px-3 py-1 pr-10 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";
const SETTINGS_CARD_CLASSNAME = "gap-3 py-3";
const SETTINGS_CARD_CONTENT_CLASSNAME = "px-5 pt-0";
const SETTINGS_TWO_COLUMN_GRID_CLASSNAME = "grid gap-3 lg:grid-cols-2";

function modelSupportsReasoningPreference(
  capabilities: OpenRouterModelCapabilities | null,
  preference: ReasoningPreference
): boolean {
  if (!capabilities || preference === "auto") return true;
  if (!capabilities.supportedParameters.includes("reasoning")) return false;
  if (preference === "none") return capabilities.reasoning?.mandatory !== true;

  const supportedEfforts = capabilities.reasoning?.supportedEfforts;
  return !supportedEfforts || supportedEfforts.includes(preference);
}

interface SettingRowProps {
  label: ReactNode;
  control: ReactNode;
  description?: ReactNode;
  htmlFor?: string;
  className?: string;
  controlClassName?: string;
}

function SettingRow({
  label,
  control,
  description,
  htmlFor,
  className,
  controlClassName,
}: SettingRowProps) {
  const labelContent = htmlFor ? (
    <label htmlFor={htmlFor} className="text-sm font-medium leading-none">
      {label}
    </label>
  ) : (
    <p className="text-sm font-medium leading-none">{label}</p>
  );

  return (
    <div className={`flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6 ${className ?? ""}`}>
      <div className="min-w-0 flex-1 space-y-1">
        {labelContent}
        {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
      </div>
      <div className={`w-full min-w-0 shrink-0 lg:w-auto lg:min-w-[240px] lg:max-w-[360px] ${controlClassName ?? ""}`}>
        {control}
      </div>
    </div>
  );
}

function groupVoicesBySpeaker(voices: VoiceOption[]): SpeakerGroup[] {
  const groups = new Map<string, VoiceOption[]>();

  for (const voice of voices) {
    const existing = groups.get(voice.speakerName) ?? [];
    existing.push(voice);
    groups.set(voice.speakerName, existing);
  }

  return Array.from(groups.entries()).map(([speakerName, styles]) => ({
    speakerName,
    englishName: SPEAKER_ENGLISH_NAMES[speakerName] ?? speakerName,
    styles,
  }));
}

export function Settings() {
  const { locale, setLocale, t } = useI18n();
  const [anthropicKey, setAnthropicKeyState] = useState("");
  const [openaiKey, setOpenaiKeyState] = useState("");
  const [openrouterKey, setOpenrouterKeyState] = useState("");
  const [openrouterModel, setOpenrouterModelState] = useState("");
  const [localBaseUrl, setLocalBaseUrlState] = useState("");
  const [localModel, setLocalModelState] = useState("");
  const [localApiKey, setLocalApiKeyState] = useState("");
  const [localModels, setLocalModels] = useState<string[]>([]);
  const [loadingLocalModels, setLoadingLocalModels] = useState(false);
  const [openrouterCapabilities, setOpenrouterCapabilities] =
    useState<OpenRouterModelCapabilities | null>(null);
  const [loadingOpenrouterCapabilities, setLoadingOpenrouterCapabilities] = useState(false);
  const [openrouterCapabilityError, setOpenrouterCapabilityError] = useState<string | null>(null);
  const [reasoningPreference, setReasoningPreferenceState] =
    useState<ReasoningPreference>(getReasoningPreference());
  const [automaticModelRecovery, setAutomaticModelRecoveryState] = useState(
    isAutomaticModelRecoveryEnabled()
  );
  const [showAnthropicKey, setShowAnthropicKey] = useState(false);
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [showOpenrouterKey, setShowOpenrouterKey] = useState(false);
  const [showLocalApiKey, setShowLocalApiKey] = useState(false);
  const [llmProvider, setLlmProviderState] = useState<LLMProviderType>(getLLMProvider());
  const [jlptLevel, setJlptLevel] = useState<JLPTLevel>("N5");
  const [autoAdjust, setAutoAdjust] = useState(false);
  const [responseLength, setResponseLengthState] = useState<ResponseLength>("natural");
  const [includeFlashcardVocab, setIncludeFlashcardVocab] = useState(true);
  const [displayMode, setDisplayModeState] = useState<DisplayMode>(getDisplayMode());
  const [fontScale, setFontScaleState] = useState(getFontScale);
  const [profileName, setProfileName] = useState("");
  const [profileAge, setProfileAge] = useState("");
  const [profileAboutYou, setProfileAboutYou] = useState("");
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  
  // TTS engine settings
  const [ttsEngine, setTtsEngine] = useState<TTSEngineType>(getStoredEngineType());
  const irodori = useIrodoriInstall();
  const [engineAvailable, setEngineAvailable] = useState(false);
  const [voiceOptions, setVoiceOptions] = useState<VoiceOption[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(getDefaultVoiceId());
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);

  // Transcription engine state
  const [voiceInputMode, setVoiceInputModeState] = useState<VoiceInputMode>(getVoiceInputMode());
  const [transcriptionEngine, setTranscriptionEngineState] = useState<TranscriptionEngine>(getTranscriptionEngine());
  const [whisperStatus, setWhisperStatus] = useState<WhisperModelStatus | null>(null);
  const [whisperDownloading, setWhisperDownloading] = useState(false);
  const [whisperProgress, setWhisperProgress] = useState<DownloadProgress | null>(null);
  const [whisperDeleting, setWhisperDeleting] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [whisperDiagnostics, setWhisperDiagnostics] = useState<WhisperDiagnosticEntry[]>([]);
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  const [availableUpdateVersion, setAvailableUpdateVersion] = useState<string | null>(null);
  const [isCheckingForUpdates, setIsCheckingForUpdates] = useState(false);
  const [isInstallingUpdate, setIsInstallingUpdate] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const jlptLevels = useMemo(
    () => [
      { value: "N5" as const, label: t("settings.jlptN5Label"), description: t("settings.jlptN5Description") },
      { value: "N4" as const, label: t("settings.jlptN4Label"), description: t("settings.jlptN4Description") },
      { value: "N3" as const, label: t("settings.jlptN3Label"), description: t("settings.jlptN3Description") },
      { value: "N2" as const, label: t("settings.jlptN2Label"), description: t("settings.jlptN2Description") },
      { value: "N1" as const, label: t("settings.jlptN1Label"), description: t("settings.jlptN1Description") },
    ],
    [t]
  );

  const speakerGroups = useMemo(
    () => groupVoicesBySpeaker(voiceOptions),
    [voiceOptions]
  );

  const selectedVoice = useMemo(
    () => voiceOptions.find((voice) => voice.id === selectedVoiceId) ?? null,
    [voiceOptions, selectedVoiceId]
  );

  const selectedSpeakerName = useMemo(() => {
    if (speakerGroups.length === 0) return "";
    const preferred = selectedVoice?.speakerName;
    if (preferred && speakerGroups.some((group) => group.speakerName === preferred)) {
      return preferred;
    }
    return speakerGroups[0].speakerName;
  }, [speakerGroups, selectedVoice]);

  const selectedSpeaker = useMemo(
    () => speakerGroups.find((group) => group.speakerName === selectedSpeakerName) ?? null,
    [speakerGroups, selectedSpeakerName]
  );

  const selectedStyleId = useMemo(() => {
    if (!selectedSpeaker || selectedSpeaker.styles.length === 0) return "";
    const hasSelectedStyle = selectedSpeaker.styles.some((style) => style.id === selectedVoiceId);
    return hasSelectedStyle ? selectedVoiceId : selectedSpeaker.styles[0].id;
  }, [selectedSpeaker, selectedVoiceId]);

  const selectedReasoningCapabilities =
    llmProvider === "openrouter" ? openrouterCapabilities : null;

  useEffect(() => {
    const existingAnthropicKey = getApiKey();
    const existingOpenaiKey = getOpenAIApiKey();
    const existingOpenrouterKey = getOpenRouterApiKey();

    if (existingAnthropicKey) setAnthropicKeyState(existingAnthropicKey);
    if (existingOpenaiKey) setOpenaiKeyState(existingOpenaiKey);
    if (existingOpenrouterKey) setOpenrouterKeyState(existingOpenrouterKey);
    setOpenrouterModelState(getOpenRouterModel());
    setLocalBaseUrlState(getLocalBaseUrl());
    setLocalModelState(getLocalModel());
    setLocalApiKeyState(getLocalApiKey() ?? "");
    setLlmProviderState(getLLMProvider());
    setSelectedVoiceId(getDefaultVoiceId());
    setTtsEngine(getStoredEngineType());

    getUserProfile().then((profile) => {
      setJlptLevel(profile.jlpt_level);
      setAutoAdjust(profile.auto_adjust_level);
      setResponseLengthState(profile.response_length ?? "natural");
      setIncludeFlashcardVocab(profile.include_flashcard_vocab_in_conversations ?? true);
      setProfileName(profile.name ?? "");
      setProfileAge(profile.age !== undefined ? String(profile.age) : "");
      setProfileAboutYou(profile.aboutYou ?? "");
    });
  }, []);

  useEffect(() => {
    const savedModel = getOpenRouterModel();
    if (llmProvider !== "openrouter" || openrouterModel.trim() !== savedModel) return;

    let cancelled = false;
    setLoadingOpenrouterCapabilities(true);
    setOpenrouterCapabilityError(null);
    getOpenRouterModelCapabilities(savedModel)
      .then((capabilities) => {
        if (cancelled) return;
        setOpenrouterCapabilities(capabilities);
        if (!modelSupportsReasoningPreference(capabilities, reasoningPreference)) {
          setReasoningPreferenceState("auto");
          setReasoningPreference("auto");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setOpenrouterCapabilities(null);
        setOpenrouterCapabilityError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingOpenrouterCapabilities(false);
      });

    return () => {
      cancelled = true;
    };
  }, [llmProvider, openrouterModel, reasoningPreference]);

  useEffect(() => {
    getVersion()
      .then((version) => setAppVersion(version))
      .catch(() => setAppVersion(""));
  }, []);

  const refreshAvailableUpdate = useCallback(async () => {
    const result = await getAvailableAppUpdate();
    if (result.status === "available") {
      setAvailableUpdateVersion(result.version ?? null);
    } else {
      setAvailableUpdateVersion(null);
    }
    return result;
  }, []);

  useEffect(() => {
    void refreshAvailableUpdate();
  }, [refreshAvailableUpdate]);

  // Load Whisper model status
  const refreshWhisperStatus = useCallback(async () => {
    try {
      const status = await getWhisperModelStatus();
      setWhisperStatus(status);
    } catch (err) {
      console.error("Failed to get whisper status:", err);
    }
  }, []);

  useEffect(() => {
    refreshWhisperStatus();
  }, [refreshWhisperStatus]);

  const handleTranscriptionEngineChange = (engine: TranscriptionEngine) => {
    setTranscriptionEngineState(engine);
    setTranscriptionEngine(engine);
    setMessage({
      type: "success",
      text: t("settings.speechRecognitionSet", {
        engine: engine === "local" ? "Local Whisper" : "OpenAI API",
      }),
    });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleVoiceInputModeChange = (mode: VoiceInputMode) => {
    setVoiceInputModeState(mode);
    setVoiceInputMode(mode);
    setMessage({
      type: "success",
      text: t("settings.voiceInputSet", {
        mode:
          mode === "push-to-talk"
            ? t("settings.voiceInputPushToTalk")
            : t("settings.voiceInputAutomatic"),
      }),
    });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleDownloadWhisperModel = async () => {
    setWhisperDownloading(true);
    setWhisperProgress(null);
    try {
      await loadWhisperModel((progress) => setWhisperProgress(progress));
      await refreshWhisperStatus();
      setMessage({ type: "success", text: t("settings.whisperDownloaded") });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to download whisper model:", err);
      setMessage({ type: "error", text: t("settings.whisperDownloadFailed") });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setWhisperDownloading(false);
      setWhisperProgress(null);
    }
  };

  const handleDeleteWhisperModel = async () => {
    if (!window.confirm(t("settings.deleteWhisperConfirm"))) return;
    setWhisperDeleting(true);
    try {
      await deleteWhisperModel();
      await refreshWhisperStatus();
      setMessage({ type: "success", text: t("settings.whisperDeleted") });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to delete whisper model:", err);
      setMessage({ type: "error", text: t("settings.whisperDeleteFailed") });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setWhisperDeleting(false);
    }
  };

  const refreshWhisperDiagnostics = useCallback(async () => {
    setDiagnosticsLoading(true);
    try {
      setWhisperDiagnostics(await getWhisperDiagnostics());
    } catch (err) {
      console.error("Failed to load Whisper diagnostics:", err);
      setMessage({ type: "error", text: t("settings.diagnosticsLoadFailed") });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setDiagnosticsLoading(false);
    }
  }, [t]);

  const handleDiagnosticsToggle = () => {
    const nextOpen = !diagnosticsOpen;
    setDiagnosticsOpen(nextOpen);
    if (nextOpen) {
      void refreshWhisperDiagnostics();
    }
  };

  const formatDiagnosticEntry = useCallback(
    (entry: WhisperDiagnosticEntry) => {
      const audioSeconds = (entry.audio_duration_ms / 1000).toFixed(2);
      const processingSeconds = (entry.processing_duration_ms / 1000).toFixed(2);
      const realTimeFactor = entry.audio_duration_ms > 0
        ? (entry.processing_duration_ms / entry.audio_duration_ms).toFixed(2)
        : "n/a";
      const parts = [
        new Date(entry.timestamp_ms).toLocaleString(locale),
        entry.status,
        entry.backend,
        `threads=${entry.thread_count}/${entry.logical_processor_count}`,
        `audio=${audioSeconds}s`,
        `processing=${processingSeconds}s`,
        `processing/audio=${realTimeFactor}x`,
        `language=${entry.language}`,
      ];
      if (entry.error) parts.push(`error=${entry.error}`);
      return parts.join(" | ");
    },
    [locale]
  );

  const handleCopyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(
        whisperDiagnostics.map(formatDiagnosticEntry).join("\n")
      );
      setMessage({ type: "success", text: t("settings.diagnosticsCopied") });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to copy Whisper diagnostics:", err);
      setMessage({ type: "error", text: t("settings.diagnosticsCopyFailed") });
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleClearDiagnostics = async () => {
    try {
      await clearWhisperDiagnostics();
      setWhisperDiagnostics([]);
      setMessage({ type: "success", text: t("settings.diagnosticsCleared") });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to clear Whisper diagnostics:", err);
      setMessage({ type: "error", text: t("settings.diagnosticsClearFailed") });
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const voiceRequest = useRef(0);
  const loadVoices = useCallback(async () => {
    const request = ++voiceRequest.current;
    setLoadingVoices(true);
    try {
      const initialized = await initializeTTS(ttsEngine);
      if (request !== voiceRequest.current) return;
      setEngineAvailable(initialized.available);

      if (initialized.available) {
        const options = await getAllVoiceOptions();
        if (request !== voiceRequest.current) return;
        setVoiceOptions(options);
        setSelectedVoiceId(initialized.speakerId);
      } else {
        setVoiceOptions([]);
      }
    } catch (err) {
      console.error("Failed to load voices:", err);
    } finally {
      if (request === voiceRequest.current) setLoadingVoices(false);
    }
  }, [ttsEngine]);

  useEffect(() => {
    loadVoices();
  }, [loadVoices]);

  useEffect(() => {
    const syncEngine = () => {
      const active = getStoredEngineType();
      if (active === ttsEngine) void loadVoices();
      else {
        setEngineAvailable(false);
        setVoiceOptions([]);
        setTtsEngine(active);
      }
    };
    window.addEventListener("tts-engine-changed", syncEngine);
    return () => window.removeEventListener("tts-engine-changed", syncEngine);
  }, [ttsEngine, loadVoices]);

  const handleVoiceChange = (voiceId: string) => {
    setSelectedVoiceId(voiceId);
    setDefaultVoiceId(voiceId);
    const voice = voiceOptions.find((v) => v.id === voiceId);
    if (voice) {
      setMessage({ type: "success", text: t("settings.voiceChanged", { name: voice.name }) });
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const handleSpeakerChange = (speakerName: string) => {
    const group = speakerGroups.find((entry) => entry.speakerName === speakerName);
    if (!group || group.styles.length === 0) return;

    const preferredStyleName = selectedVoice?.styleName;
    const nextVoice =
      group.styles.find((style) => style.styleName === preferredStyleName) ??
      group.styles[0];

    handleVoiceChange(nextVoice.id);
  };

  const handleEngineChange = (engine: TTSEngineType) => {
    setTtsEngine(engine);
    setStoredEngineType(engine);
    setEngineAvailable(false);
    setVoiceOptions([]);
    setMessage({
      type: "success",
      text: t("settings.ttsEngineSet", {
        engine: getEngine(engine).name,
      }),
    });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleTestVoice = async () => {
    if (testingVoice) return;
    setTestingVoice(true);
    try {
      const sample = ttsEngine === "irodori" ? "明日は七時に駅で待ち合わせね。あっ、やっぱり七時半でもいい？" : "こんにちは！私はあなたの日本語の練習相手です。";
      await speak(sample, {
        voiceId: selectedVoiceId,
      });
    } catch (err) {
      console.error("Failed to test voice:", err);
      setMessage({ type: "error", text: t(ttsEngine === "irodori" ? "settings.irodoriFailed" : "settings.testAudioFailed") });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setTestingVoice(false);
    }
  };

  const handleJlptChange = async (level: JLPTLevel) => {
    setJlptLevel(level);
    await updateUserProfile({ jlpt_level: level });
    setMessage({ type: "success", text: t("settings.jlptSet", { level }) });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleAutoAdjustChange = async (enabled: boolean) => {
    setAutoAdjust(enabled);
    await updateUserProfile({ auto_adjust_level: enabled });
  };

  const handleJlptSelectionChange = async (value: JLPTLevel | "auto") => {
    if (value === "auto") {
      await handleAutoAdjustChange(true);
      return;
    }

    if (autoAdjust) {
      await handleAutoAdjustChange(false);
    }

    await handleJlptChange(value);
  };

  const handleResponseLengthChange = async (length: ResponseLength) => {
    setResponseLengthState(length);
    await updateUserProfile({ response_length: length });
    const labels: Record<ResponseLength, string> = {
      short: t("settings.responseShort"),
      natural: t("settings.responseNatural"),
      long: t("settings.responseLong"),
    };
    setMessage({ type: "success", text: t("settings.responseLengthSet", { label: labels[length] }) });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleIncludeFlashcardVocabChange = async (enabled: boolean) => {
    setIncludeFlashcardVocab(enabled);
    await updateUserProfile({ include_flashcard_vocab_in_conversations: enabled });
    setMessage({
      type: "success",
      text: enabled
        ? t("settings.scenarioReviewEnabled")
        : t("settings.scenarioReviewDisabled"),
    });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleDisplayModeChange = (mode: DisplayMode) => {
    setDisplayModeState(mode);
    setDisplayMode(mode);
    const labels: Record<DisplayMode, string> = {
      light: t("settings.light"),
      dark: t("settings.dark"),
      system: t("settings.system"),
    };
    setMessage({ type: "success", text: t("settings.displayModeSet", { label: labels[mode] }) });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleFontScaleChange = (value: number) => {
    const clamped = Math.min(150, Math.max(100, value));
    setFontScaleState(clamped);
    setFontScale(clamped);
  };

  const handleSavePersonalContext = async () => {
    const trimmedName = profileName.trim();
    const trimmedAbout = profileAboutYou.trim();
    const trimmedAge = profileAge.trim();

    if (trimmedAge && !/^\d+$/.test(trimmedAge)) {
      setMessage({ type: "error", text: t("settings.ageWholeNumber") });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    const parsedAge = trimmedAge ? Number(trimmedAge) : undefined;
    await updateUserProfile({
      name: trimmedName || undefined,
      age: parsedAge,
      aboutYou: trimmedAbout || undefined,
    });
    setMessage({ type: "success", text: t("settings.personalContextSaved") });
    setTimeout(() => setMessage(null), 3000);
  };

  const maskKey = (key: string) => {
    if (!key) return "";
    if (key.length <= 8) return "••••••••";
    return key.slice(0, 7) + "••••••••" + key.slice(-4);
  };

  const handleLLMProviderChange = (provider: LLMProviderType) => {
    setLlmProviderState(provider);
    setLLMProvider(provider);
    setMessage({
      type: "success",
      text: t("settings.llmProviderSet", {
        provider:
          provider === "anthropic"
            ? "Anthropic (direct)"
            : provider === "openrouter"
              ? "OpenRouter"
              : "Local model",
      }),
    });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleSaveAnthropicKey = () => {
    const trimmed = anthropicKey.trim();
    if (!trimmed) {
      setMessage({ type: "error", text: t("settings.enterAnthropicKey") });
      return;
    }
    if (!trimmed.startsWith("sk-ant-")) {
      setMessage({
        type: "error",
        text: t("settings.invalidAnthropicKey"),
      });
      return;
    }
    setApiKey(trimmed);
    setMessage({ type: "success", text: t("settings.anthropicSaved") });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleSaveOpenrouterKey = () => {
    const trimmed = openrouterKey.trim();
    if (!trimmed) {
      setMessage({ type: "error", text: t("settings.enterOpenRouterKey") });
      return;
    }
    if (!trimmed.startsWith("sk-or-")) {
      setMessage({
        type: "error",
        text: t("settings.invalidOpenRouterKey"),
      });
      return;
    }
    setOpenRouterApiKey(trimmed);
    setMessage({ type: "success", text: t("settings.openRouterSaved") });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleLoadOpenrouterCapabilities = async (
    modelId: string = openrouterModel,
    forceRefresh: boolean = true
  ) => {
    const trimmed = modelId.trim();
    if (!trimmed) return;

    setLoadingOpenrouterCapabilities(true);
    setOpenrouterCapabilityError(null);
    try {
      const capabilities = await getOpenRouterModelCapabilities(trimmed, { forceRefresh });
      setOpenrouterCapabilities(capabilities);
      if (!modelSupportsReasoningPreference(capabilities, reasoningPreference)) {
        setReasoningPreferenceState("auto");
        setReasoningPreference("auto");
      }
    } catch (err) {
      setOpenrouterCapabilities(null);
      setOpenrouterCapabilityError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingOpenrouterCapabilities(false);
    }
  };

  const handleSaveOpenrouterModel = async () => {
    const trimmed = openrouterModel.trim();
    if (!trimmed) {
      setMessage({ type: "error", text: t("settings.enterModelName") });
      return;
    }
    setOpenRouterModel(trimmed);
    await handleLoadOpenrouterCapabilities(trimmed);
    setMessage({ type: "success", text: t("settings.modelSet", { name: trimmed }) });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleReasoningPreferenceChange = (preference: ReasoningPreference) => {
    setReasoningPreferenceState(preference);
    setReasoningPreference(preference);
  };

  const handleAutomaticModelRecoveryChange = (enabled: boolean) => {
    setAutomaticModelRecoveryState(enabled);
    setAutomaticModelRecoveryEnabled(enabled);
  };

  const handleLoadLocalModels = async () => {
    const baseUrl = localBaseUrl.trim();
    if (!baseUrl) {
      setMessage({ type: "error", text: t("settings.enterLocalEndpoint") });
      return;
    }

    setLoadingLocalModels(true);
    try {
      const models = await listLocalModels(baseUrl, localApiKey || null);
      setLocalModels(models);
      if (models.length === 0) {
        setMessage({ type: "error", text: t("settings.noLocalModels") });
        return;
      }
      if (!models.includes(localModel)) {
        setLocalModelState(models[0]);
      }
      setMessage({
        type: "success",
        text: t("settings.localModelsLoaded", { count: models.length }),
      });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      setMessage({
        type: "error",
        text: t("settings.localModelsFailed", {
          message: err instanceof Error ? err.message : String(err),
        }),
      });
    } finally {
      setLoadingLocalModels(false);
    }
  };

  const handleSaveLocalConfig = () => {
    const baseUrl = localBaseUrl.trim().replace(/\/+$/, "");
    const model = localModel.trim();
    if (!baseUrl) {
      setMessage({ type: "error", text: t("settings.enterLocalEndpoint") });
      return;
    }
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
    } catch {
      setMessage({ type: "error", text: t("settings.invalidLocalEndpoint") });
      return;
    }
    if (!model) {
      setMessage({ type: "error", text: t("settings.enterModelName") });
      return;
    }
    setLocalBaseUrl(baseUrl);
    setLocalModel(model);
    setLocalApiKey(localApiKey);
    setLocalBaseUrlState(baseUrl);
    setMessage({ type: "success", text: t("settings.localConfigSaved") });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleSaveOpenaiKey = () => {
    const trimmed = openaiKey.trim();
    if (!trimmed) {
      setMessage({ type: "error", text: t("settings.enterOpenAiKey") });
      return;
    }
    if (!trimmed.startsWith("sk-")) {
      setMessage({
        type: "error",
        text: t("settings.invalidOpenAiKey"),
      });
      return;
    }
    setOpenAIApiKey(trimmed);
    setMessage({ type: "success", text: t("settings.openAiSaved") });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleClearAllData = async () => {
    if (
      window.confirm(t("settings.clearAllConfirm"))
    ) {
      await clearAllData();
      setAnthropicKeyState("");
      setOpenaiKeyState("");
      setOpenrouterKeyState("");
      setDisplayMode("system");
      setDisplayModeState("system");
      setFontScale(100);
      setFontScaleState(100);
      setIncludeFlashcardVocab(true);
      setProfileName("");
      setProfileAge("");
      setProfileAboutYou("");
      setMessage({ type: "success", text: t("settings.allDataCleared") });
      setApiOnboardingDismissed(false);
      clearApiKey();
      clearOpenAIApiKey();
      clearOpenRouterApiKey();
      clearModelCompatibilityPreferences();
      setReasoningPreferenceState("auto");
      setAutomaticModelRecoveryState(true);
      setOpenrouterCapabilities(null);
      setOpenrouterCapabilityError(null);
    }
  };

  const handleExportAccount = async () => {
    try {
      await exportAccountBackup();
      setMessage({ type: "success", text: t("settings.accountExported") });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to export account backup:", err);
      setMessage({ type: "error", text: t("settings.accountExportFailed") });
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const handleRestoreAccountClick = () => {
    restoreInputRef.current?.click();
  };

  const handleRestoreAccount = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;
    if (!window.confirm(t("settings.accountRestoreConfirm"))) return;

    try {
      const text = await file.text();
      await restoreAccountBackupFromText(text);
      setMessage({ type: "success", text: t("settings.accountRestored") });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to restore account backup:", err);
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : t("settings.accountRestoreFailed"),
      });
      setTimeout(() => setMessage(null), 5000);
    }
  };

  const editOpenRouterModel = (model: string) => {
    setOpenrouterModelState(model);
    setOpenrouterCapabilities(null);
    setOpenrouterCapabilityError(null);
  };

  const handleCheckForUpdates = async () => {
    if (isCheckingForUpdates || isInstallingUpdate) return;

    setIsCheckingForUpdates(true);
    try {
      const result = await refreshAvailableUpdate();
      setMessage({
        type: "success",
        text: result.status === "available" && result.version
          ? t("sidebar.updateAvailableVersion", { version: result.version })
          : appVersion
            ? t("sidebar.upToDateVersion", { version: appVersion })
            : t("sidebar.upToDate"),
      });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error("Failed to check for app updates:", err);
      setMessage({ type: "error", text: t("sidebar.updateFailed") });
      setTimeout(() => setMessage(null), 5000);
    } finally {
      setIsCheckingForUpdates(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (isInstallingUpdate) return;

    setIsInstallingUpdate(true);
    let result: AppUpdateCheckResult;
    try {
      result = await checkForAppUpdatesManually();
    } finally {
      setIsInstallingUpdate(false);
    }

    switch (result.status) {
      case "disabled":
        setMessage({ type: "error", text: result.message ?? t("sidebar.updaterDisabled") });
        break;
      case "up-to-date":
        setAvailableUpdateVersion(null);
        setMessage({
          type: "success",
          text: appVersion ? t("sidebar.upToDateVersion", { version: appVersion }) : t("sidebar.upToDate"),
        });
        break;
      case "declined":
        setAvailableUpdateVersion(result.version ?? availableUpdateVersion);
        setMessage({
          type: "success",
          text: result.version
            ? t("sidebar.updateAvailableVersion", { version: result.version })
            : t("sidebar.updateAvailable"),
        });
        break;
      case "installed":
        setAvailableUpdateVersion(null);
        setMessage({
          type: "success",
          text: result.version
            ? t("sidebar.updateInstalledVersion", { version: result.version })
            : t("sidebar.updateInstalled"),
        });
        break;
      case "error":
        setMessage({
          type: "error",
          text: result.message
            ? t("sidebar.updateFailedWithMessage", { message: result.message })
            : t("sidebar.updateFailed"),
        });
        break;
      default:
        setMessage(null);
    }

    setTimeout(() => setMessage(null), result.status === "error" ? 5000 : 3000);
    await refreshAvailableUpdate();
  };

  return (
    <div className="min-h-full bg-background p-4">
      <div className="mx-auto w-full min-w-0 max-w-3xl space-y-4 pb-4">
        <input
          ref={restoreInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleRestoreAccount}
        />

        {/* Toast message — fixed position so it doesn't shift layout */}
        {message && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200">
            <Toast tone={message.type === "success" ? "success" : "destructive"}>
              {message.text}
            </Toast>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">{t("common.settings")}</h1>
        </div>

        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("common.version")}
                description={
                  <>
                    {appVersion ? `v${appVersion}` : t("app.loading")}
                    {availableUpdateVersion && (
                      <span className="block pt-1">
                        {t("sidebar.updateAvailableVersion", { version: availableUpdateVersion })}
                      </span>
                    )}
                  </>
                }
                controlClassName="lg:min-w-0 lg:max-w-none"
                control={
                  <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleCheckForUpdates()}
                      disabled={isCheckingForUpdates || isInstallingUpdate}
                    >
                      <RefreshCw className={isCheckingForUpdates ? "animate-spin" : ""} />
                      <span>{isCheckingForUpdates ? t("sidebar.checking") : t("sidebar.update")}</span>
                    </Button>

                    {availableUpdateVersion && (
                      <Button
                        type="button"
                        onClick={() => void handleInstallUpdate()}
                        disabled={isInstallingUpdate || isCheckingForUpdates}
                      >
                        <span>
                          {isInstallingUpdate
                            ? t("sidebar.checking")
                            : t("sidebar.installUpdate", { version: availableUpdateVersion })}
                        </span>
                      </Button>
                    )}
                  </div>
                }
              />

              <SettingRow
                label={t("settings.thirdPartyCredits")}
                description={t("settings.thirdPartyCreditsDescription", {
                  credit: getVoicevoxAttribution(ttsEngine, selectedVoice),
                })}
                controlClassName="lg:min-w-0 lg:max-w-none"
                control={
                  <div className="flex justify-start lg:justify-end">
                    <ThirdPartyCreditsDialog
                      ttsEngine={ttsEngine}
                      selectedVoice={selectedVoice}
                    />
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                htmlFor="app-language-select"
                label={t("settings.languageSection")}
                description={t("settings.languageDescription")}
                control={
                  <div className="relative">
                    <select
                      id="app-language-select"
                      value={locale}
                      onChange={(e) => setLocale(e.target.value as "en" | "es")}
                      className={SELECT_CLASSNAME}
                    >
                      <option value="en">{t("common.english")}</option>
                      <option value="es">{t("common.spanish")}</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground/80" />
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Display */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("settings.display")}
                description={t("settings.displayDescription")}
                controlClassName="lg:min-w-[280px] lg:max-w-[420px]"
                control={
                  <div className="flex rounded-lg border overflow-hidden">
                    {DISPLAY_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                          displayMode === opt.value
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted"
                        }`}
                        onClick={() => handleDisplayModeChange(opt.value)}
                      >
                        {opt.value === "light"
                          ? t("settings.light")
                          : opt.value === "dark"
                            ? t("settings.dark")
                            : t("settings.system")}
                      </button>
                    ))}
                  </div>
                }
              />

              <SettingRow
                label={t("settings.fontScale")}
                description={t("settings.fontScaleDescription")}
                controlClassName="lg:min-w-0 lg:max-w-none"
                control={
                  <div className="flex items-center justify-start gap-2 lg:justify-end">
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-9 shrink-0"
                      disabled={fontScale <= 100}
                      onClick={() => handleFontScaleChange(fontScale - FONT_SCALE_STEP)}
                    >
                      <span className="text-lg leading-none">−</span>
                    </Button>
                    <span className="w-12 text-center text-sm font-medium tabular-nums">
                      {fontScale}%
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-9 shrink-0"
                      disabled={fontScale >= 150}
                      onClick={() => handleFontScaleChange(fontScale + FONT_SCALE_STEP)}
                    >
                      <span className="text-lg leading-none">+</span>
                    </Button>
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* JLPT Level */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                htmlFor="jlpt-level-select"
                label={t("settings.jlptLevel")}
                control={
                  <div className="relative">
                    <select
                      id="jlpt-level-select"
                      value={autoAdjust ? "auto" : jlptLevel}
                      onChange={(e) => void handleJlptSelectionChange(e.target.value as JLPTLevel | "auto")}
                      className={SELECT_CLASSNAME}
                    >
                      <option value="auto">{t("settings.autoAdjust")}</option>
                      {jlptLevels.map((level) => (
                        <option key={level.value} value={level.value}>
                          {level.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground/80" />
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Personal Context */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={`${SETTINGS_CARD_CONTENT_CLASSNAME} space-y-3`}>
            <p className="text-sm font-medium text-foreground">
              {t("settings.personalContext")}
            </p>

            <div className={SETTINGS_TWO_COLUMN_GRID_CLASSNAME}>
              <div className="space-y-1">
                <label htmlFor="profile-name" className="text-sm font-medium leading-none">
                  {t("settings.name")}
                </label>
                <Input
                  id="profile-name"
                  placeholder={t("settings.namePlaceholder")}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="profile-age" className="text-sm font-medium leading-none">
                  {t("settings.age")}
                </label>
                <Input
                  id="profile-age"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder={t("settings.agePlaceholder")}
                  value={profileAge}
                  onChange={(e) => setProfileAge(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-about-you" className="text-sm font-medium">{t("settings.aboutYou")}</label>
              <Textarea
                id="profile-about-you"
                rows={3}
                placeholder={t("settings.aboutYouPlaceholder")}
                value={profileAboutYou}
                onChange={(e) => setProfileAboutYou(e.target.value)}
              />
            </div>

            <div className="flex justify-end pt-1">
              <Button onClick={handleSavePersonalContext}>{t("common.save")}</Button>
            </div>
          </CardContent>
        </Card>

        {/* Response Length */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("settings.responseLength")}
                controlClassName="lg:min-w-[280px] lg:max-w-[420px]"
                control={
                  <div className="flex rounded-lg border overflow-hidden">
                    {(
                      [
                        { value: "short" as const, label: "Short" },
                        { value: "natural" as const, label: "Natural" },
                        { value: "long" as const, label: "Long" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                          responseLength === opt.value
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted"
                        }`}
                        onClick={() => handleResponseLengthChange(opt.value)}
                      >
                        {opt.value === "short"
                          ? t("settings.responseShort")
                          : opt.value === "natural"
                            ? t("settings.responseNatural")
                            : t("settings.responseLong")}
                      </button>
                    ))}
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Scenario Vocabulary Review */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                htmlFor="includeFlashcardVocab"
                label={t("settings.scenarioVocabularyToggle")}
                controlClassName="lg:min-w-0 lg:max-w-none"
                control={
                  <div className="flex h-9 items-center justify-start lg:justify-end">
                    <input
                      type="checkbox"
                      id="includeFlashcardVocab"
                      checked={includeFlashcardVocab}
                      onChange={(e) => handleIncludeFlashcardVocabChange(e.target.checked)}
                      className="border-input h-4 w-4 rounded"
                    />
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* LLM Provider */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={`${SETTINGS_CARD_CONTENT_CLASSNAME} space-y-3`}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("settings.llmProvider")}
                description={t("settings.llmDescription")}
                controlClassName="lg:min-w-[280px] lg:max-w-[420px]"
                control={
                  <div className="flex rounded-lg border overflow-hidden">
                    <button
                      className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                        llmProvider === "anthropic"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleLLMProviderChange("anthropic")}
                    >
                      Anthropic
                    </button>
                    <button
                      className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                        llmProvider === "openrouter"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleLLMProviderChange("openrouter")}
                    >
                      OpenRouter
                    </button>
                    <button
                      className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                        llmProvider === "local"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleLLMProviderChange("local")}
                    >
                      Local
                    </button>
                  </div>
                }
              />
            </div>

            {llmProvider === "anthropic" ? (
              <div className="border-t border-border pt-3">
                <SettingRow
                  label="Anthropic API key"
                  description={
                    <>
                      {t("settings.anthropicDescription")}{" "}
                      <a
                        href="https://console.anthropic.com/settings/keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-foreground"
                      >
                        Get key
                      </a>
                    </>
                  }
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <div className="flex gap-2">
                      <Input
                        type={showAnthropicKey ? "text" : "password"}
                        placeholder="sk-ant-..."
                        value={showAnthropicKey ? anthropicKey : maskKey(anthropicKey)}
                        onChange={(e) => setAnthropicKeyState(e.target.value)}
                        onFocus={() => setShowAnthropicKey(true)}
                        onBlur={() => setShowAnthropicKey(false)}
                        className="flex-1"
                      />
                      <Button onClick={handleSaveAnthropicKey}>{t("common.save")}</Button>
                    </div>
                  }
                />
              </div>
            ) : llmProvider === "openrouter" ? (
              <div className="space-y-3 border-t border-border pt-3">
                <SettingRow
                  label="OpenRouter API key"
                  description={
                    <>
                      {t("settings.openrouterDescription")}{" "}
                      <a
                        href="https://openrouter.ai/keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-foreground"
                      >
                        Get key
                      </a>
                    </>
                  }
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <div className="flex gap-2">
                      <Input
                        type={showOpenrouterKey ? "text" : "password"}
                        placeholder="sk-or-..."
                        value={showOpenrouterKey ? openrouterKey : maskKey(openrouterKey)}
                        onChange={(e) => setOpenrouterKeyState(e.target.value)}
                        onFocus={() => setShowOpenrouterKey(true)}
                        onBlur={() => setShowOpenrouterKey(false)}
                        className="flex-1"
                      />
                      <Button onClick={handleSaveOpenrouterKey}>{t("common.save")}</Button>
                    </div>
                  }
                />

                <SettingRow
                  label={t("api.model")}
                  description={
                    <>
                      {t("settings.modelHelp", { example: DEFAULT_OPENROUTER_MODEL }).split("openrouter.ai/models")[0]}
                      <a
                        href="https://openrouter.ai/models"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-foreground"
                      >
                        openrouter.ai/models
                      </a>
                    </>
                  }
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <div className="flex flex-wrap gap-2">
                      <OpenRouterPresets model={openrouterModel} onChange={editOpenRouterModel} />
                      <Input
                        placeholder={DEFAULT_OPENROUTER_MODEL}
                        aria-label={t("api.model")}
                        value={openrouterModel}
                        onChange={(e) => editOpenRouterModel(e.target.value)}
                        className="flex-1"
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => void handleLoadOpenrouterCapabilities()}
                        disabled={loadingOpenrouterCapabilities || !openrouterModel.trim()}
                        title={t("settings.checkModelCapabilities")}
                        aria-label={t("settings.checkModelCapabilities")}
                      >
                        <RefreshCw
                          className={`size-4 ${loadingOpenrouterCapabilities ? "animate-spin" : ""}`}
                        />
                      </Button>
                      <Button onClick={() => void handleSaveOpenrouterModel()}>
                        {t("common.save")}
                      </Button>
                    </div>
                  }
                />

                {(openrouterCapabilities || openrouterCapabilityError) && (
                  <div className="rounded-lg border bg-background px-3 py-2 text-sm">
                    {openrouterCapabilities ? (
                      <>
                        <p className="font-medium">{openrouterCapabilities.name}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <Badge
                            variant={
                              openrouterCapabilities.supportedParameters.includes("reasoning")
                                ? "success"
                                : "neutral"
                            }
                          >
                            {t("settings.capabilityReasoning")}
                          </Badge>
                          <Badge
                            variant={
                              openrouterCapabilities.supportedParameters.includes("structured_outputs") ||
                              openrouterCapabilities.supportedParameters.includes("response_format")
                                ? "success"
                                : "neutral"
                            }
                          >
                            {t("settings.capabilityStructuredJson")}
                          </Badge>
                          <Badge
                            variant={
                              openrouterCapabilities.supportedParameters.includes("tools")
                                ? "success"
                                : "neutral"
                            }
                          >
                            {t("settings.capabilityTools")}
                          </Badge>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {t("settings.capabilitiesLoaded")}
                        </p>
                      </>
                    ) : (
                      <p className="text-destructive">
                        {t("settings.capabilitiesFailed", {
                          message: openrouterCapabilityError ?? "",
                        })}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 border-t border-border pt-3">
                <SettingRow
                  label={t("settings.localEndpoint")}
                  description={t("settings.localDescription")}
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <Input
                      placeholder="http://127.0.0.1:11434/v1"
                      value={localBaseUrl}
                      onChange={(e) => setLocalBaseUrlState(e.target.value)}
                    />
                  }
                />

                <SettingRow
                  label={t("api.model")}
                  description={t("settings.localModelHelp")}
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <div className="flex gap-2">
                      <Input
                        list="local-llm-models"
                        placeholder="llama3.2"
                        value={localModel}
                        onChange={(e) => setLocalModelState(e.target.value)}
                        className="flex-1"
                      />
                      <datalist id="local-llm-models">
                        {localModels.map((model) => (
                          <option key={model} value={model} />
                        ))}
                      </datalist>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => void handleLoadLocalModels()}
                        disabled={loadingLocalModels}
                        title={t("settings.loadLocalModels")}
                        aria-label={t("settings.loadLocalModels")}
                      >
                        <RefreshCw className={`size-4 ${loadingLocalModels ? "animate-spin" : ""}`} />
                      </Button>
                      <Button onClick={handleSaveLocalConfig}>{t("common.save")}</Button>
                    </div>
                  }
                />

                <SettingRow
                  label={t("settings.localApiKey")}
                  description={t("settings.localApiKeyHelp")}
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <Input
                      type={showLocalApiKey ? "text" : "password"}
                      placeholder={t("settings.optional")}
                      value={showLocalApiKey ? localApiKey : maskKey(localApiKey)}
                      onChange={(e) => setLocalApiKeyState(e.target.value)}
                      onFocus={() => setShowLocalApiKey(true)}
                      onBlur={() => setShowLocalApiKey(false)}
                    />
                  }
                />
              </div>
            )}

            {llmProvider !== "anthropic" && (
              <div className="divide-y divide-border border-t border-border pt-3">
                <SettingRow
                  htmlFor="model-reasoning-preference"
                  label={t("settings.reasoningPreference")}
                  description={t("settings.reasoningPreferenceDescription")}
                  controlClassName="lg:min-w-[240px] lg:max-w-[320px]"
                  control={
                    <div className="relative">
                      <select
                        id="model-reasoning-preference"
                        value={reasoningPreference}
                        onChange={(event) =>
                          handleReasoningPreferenceChange(
                            event.target.value as ReasoningPreference
                          )
                        }
                        className={SELECT_CLASSNAME}
                      >
                        <option value="auto">{t("settings.reasoningAuto")}</option>
                        <option
                          value="none"
                          disabled={!modelSupportsReasoningPreference(selectedReasoningCapabilities, "none")}
                        >
                          {t("settings.reasoningNone")}
                        </option>
                        <option
                          value="minimal"
                          disabled={!modelSupportsReasoningPreference(selectedReasoningCapabilities, "minimal")}
                        >
                          {t("settings.reasoningMinimal")}
                        </option>
                        <option
                          value="low"
                          disabled={!modelSupportsReasoningPreference(selectedReasoningCapabilities, "low")}
                        >
                          {t("settings.reasoningLow")}
                        </option>
                        <option
                          value="medium"
                          disabled={!modelSupportsReasoningPreference(selectedReasoningCapabilities, "medium")}
                        >
                          {t("settings.reasoningMedium")}
                        </option>
                        <option
                          value="high"
                          disabled={!modelSupportsReasoningPreference(selectedReasoningCapabilities, "high")}
                        >
                          {t("settings.reasoningHigh")}
                        </option>
                        <option
                          value="max"
                          disabled={!modelSupportsReasoningPreference(selectedReasoningCapabilities, "max")}
                        >
                          {t("settings.reasoningMax")}
                        </option>
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground/80" />
                    </div>
                  }
                />

                <SettingRow
                  htmlFor="automatic-model-recovery"
                  label={t("settings.automaticModelRecovery")}
                  description={t("settings.automaticModelRecoveryDescription")}
                  controlClassName="lg:min-w-0 lg:max-w-none"
                  control={
                    <div className="flex h-9 items-center justify-start lg:justify-end">
                      <input
                        type="checkbox"
                        id="automatic-model-recovery"
                        checked={automaticModelRecovery}
                        onChange={(event) =>
                          handleAutomaticModelRecoveryChange(event.target.checked)
                        }
                        className="border-input h-4 w-4 rounded"
                      />
                    </div>
                  }
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* TTS Engine */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={`${SETTINGS_CARD_CONTENT_CLASSNAME} space-y-3`}>
            {!irodori.available && <IrodoriSetup />}
            <fieldset disabled={!!irodori.progress || irodori.choosing} className="flex rounded-lg border overflow-hidden disabled:opacity-60">
              <button
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                  ttsEngine === "voicevox"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted"
                }`}
                onClick={() => handleEngineChange("voicevox")}
              >
                VOICEVOX
              </button>
              <button
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                  ttsEngine === "sbv2"
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted"
                }`}
                onClick={() => handleEngineChange("sbv2")}
              >
                Style-Bert-VITS2
              </button>
              {(irodori.available || ttsEngine === "irodori") && <button
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${ttsEngine === "irodori" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                disabled={!irodori.available}
                onClick={() => handleEngineChange("irodori")}
              >
                Irodori
              </button>}
              <button
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${ttsEngine === "chibi" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                onClick={() => handleEngineChange("chibi")}
              >
                Chibi
              </button>
            </fieldset>

            {ttsEngine === "chibi" ? (
              <p className="text-sm text-muted-foreground">{t("settings.chibiInfo")}</p>
            ) : ttsEngine === "irodori" ? (
              irodori.available && <IrodoriSetup />
            ) : ttsEngine === "voicevox" ? (
              <VoicevoxControl />
            ) : (
              <SBV2Control />
            )}

            <div className="border-t border-border pt-3">
              <p className="text-sm text-muted-foreground">
              {t("settings.aiVoiceDescription")}
              </p>

              {loadingVoices ? (
                <p className="pt-3 text-sm text-muted-foreground">{t("settings.loadingVoices")}</p>
              ) : !engineAvailable && ttsEngine === "irodori" ? null : !engineAvailable ? (
                <Alert className="mt-3">
                  <AlertDescription>
                    {ttsEngine === "chibi" ? t("settings.chibiFailed") : ttsEngine === "voicevox"
                      ? t("settings.voicevoxNotRunning")
                      : t("settings.sbv2NotRunning")}
                  </AlertDescription>
                </Alert>
              ) : voiceOptions.length === 0 ? (
                <p className="pt-3 text-sm text-muted-foreground">{t("settings.noVoices")}</p>
              ) : (
                <div className="space-y-3 pt-3">
                  <div className={ttsEngine === "chibi" ? undefined : SETTINGS_TWO_COLUMN_GRID_CLASSNAME}>
                    <div className="space-y-1">
                      <label htmlFor="voice-speaker-select" className="text-sm font-medium leading-none">
                        {t("settings.voiceLabel")}
                      </label>
                      <div className="relative">
                        <select
                          id="voice-speaker-select"
                          value={selectedSpeakerName}
                          onChange={(e) => handleSpeakerChange(e.target.value)}
                          className={SELECT_CLASSNAME}
                        >
                          {speakerGroups.map((group) => (
                            <option key={group.speakerName} value={group.speakerName}>
                              {group.englishName !== group.speakerName
                                ? `${group.englishName} (${group.speakerName})`
                                : group.englishName}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground/80" />
                      </div>
                    </div>

                    {ttsEngine !== "chibi" && <div className="space-y-1">
                      <label htmlFor="voice-style-select" className="text-sm font-medium leading-none">
                        {t("settings.styleLabel")}
                      </label>
                      <div className="relative">
                        <select
                          id="voice-style-select"
                          value={selectedStyleId}
                          onChange={(e) => handleVoiceChange(e.target.value)}
                          className={SELECT_CLASSNAME}
                          disabled={!selectedSpeaker || selectedSpeaker.styles.length === 0}
                        >
                          {selectedSpeaker?.styles.map((voice) => {
                            const styleEn = STYLE_ENGLISH_NAMES[voice.styleName];
                            return (
                              <option key={voice.id} value={voice.id}>
                                {styleEn && styleEn !== voice.styleName
                                  ? `${styleEn} (${voice.styleName})`
                                  : voice.styleName}
                              </option>
                            );
                          })}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-foreground/80" />
                      </div>
                    </div>}
                  </div>

                  {selectedVoice && (
                    <p className="text-xs text-muted-foreground">
                      {t("settings.selectedVoice", { name: selectedVoice.name })}
                    </p>
                  )}

                  <div className="flex gap-2 pt-1">
                    <Button
                      variant="outline"
                      onClick={handleTestVoice}
                      disabled={testingVoice}
                      className="flex-1"
                    >
                      {testingVoice ? t("settings.playing") : t("settings.testVoice")}
                    </Button>
                    <Button variant="ghost" onClick={loadVoices} disabled={loadingVoices}>
                      {t("common.refresh")}
                    </Button>
                  </div>
                </div>
              )}

              {(ttsEngine === "voicevox" || ttsEngine === "chibi") && (
                <div className="mt-3 border-t border-border pt-3">
                  <SettingRow
                    label={t("settings.speechSpeed")}
                    description={t("settings.speechSpeedDescription")}
                    controlClassName="flex justify-end"
                    control={<SpeechRateControl size="settings" />}
                  />
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Speech Recognition */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={`${SETTINGS_CARD_CONTENT_CLASSNAME} space-y-3`}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("settings.voiceInput")}
                description={t("settings.voiceInputDescription")}
                controlClassName="lg:min-w-[280px] lg:max-w-[420px]"
                control={
                  <div className="flex overflow-hidden rounded-lg border">
                    <button
                      type="button"
                      aria-pressed={voiceInputMode === "automatic"}
                      className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                        voiceInputMode === "automatic"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleVoiceInputModeChange("automatic")}
                    >
                      {t("settings.voiceInputAutomatic")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={voiceInputMode === "push-to-talk"}
                      className={`flex-1 border-l py-2.5 text-sm font-medium transition-colors ${
                        voiceInputMode === "push-to-talk"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleVoiceInputModeChange("push-to-talk")}
                    >
                      {t("settings.voiceInputPushToTalk")}
                    </button>
                  </div>
                }
              />
              <SettingRow
                label={t("settings.speechRecognition")}
                description={t("settings.speechRecognitionDescription")}
                controlClassName="lg:min-w-[280px] lg:max-w-[420px]"
                control={
                  <div className="flex rounded-lg border overflow-hidden">
                    <button
                      className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                        transcriptionEngine === "local"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleTranscriptionEngineChange("local")}
                    >
                      Local Whisper
                    </button>
                    <button
                      className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                        transcriptionEngine === "openai"
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                      onClick={() => handleTranscriptionEngineChange("openai")}
                    >
                      OpenAI API
                    </button>
                  </div>
                }
              />
            </div>

            {transcriptionEngine === "local" ? (
              <div className="space-y-3">
                {whisperStatus && (
                  <div className="rounded-lg border p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{t("settings.whisperModel")}</span>
                      {whisperStatus.model_exists && whisperStatus.model_size_bytes > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {t("settings.sizeMb", {
                            size: (whisperStatus.model_size_bytes / (1024 * 1024)).toFixed(0),
                          })}
                        </span>
                      )}
                      <Badge
                        variant={
                          whisperStatus.loaded
                            ? "success"
                            : whisperStatus.model_exists
                              ? "warning"
                              : "neutral"
                        }
                        className="text-xs"
                      >
                        {whisperStatus.loaded ? t("settings.loaded") : whisperStatus.model_exists ? t("settings.downloaded") : t("settings.notDownloaded")}
                      </Badge>
                      <div className="ml-auto flex flex-wrap gap-2">
                        {!whisperStatus.model_exists ? (
                          <Button
                            size="sm"
                            onClick={handleDownloadWhisperModel}
                            disabled={whisperDownloading}
                          >
                            {whisperDownloading ? t("settings.downloading") : t("settings.downloadModel")}
                          </Button>
                        ) : !whisperStatus.loaded ? (
                          <Button
                            size="sm"
                            onClick={handleDownloadWhisperModel}
                            disabled={whisperDownloading}
                          >
                            {whisperDownloading ? t("app.loading") : t("settings.loadModel")}
                          </Button>
                        ) : null}
                        {whisperStatus.model_exists && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleDeleteWhisperModel}
                            disabled={whisperDeleting || whisperDownloading}
                          >
                            {whisperDeleting ? t("settings.deleting") : t("settings.deleteModel")}
                          </Button>
                        )}
                      </div>
                    </div>

                    {whisperDownloading && whisperProgress && (
                      <div className="space-y-1">
                        <Progress value={whisperProgress.percent} />
                        <p className="text-xs text-muted-foreground text-right">
                          {whisperProgress.percent.toFixed(0)}% — {(whisperProgress.downloaded / (1024 * 1024)).toFixed(0)} / {(whisperProgress.total / (1024 * 1024)).toFixed(0)} MB
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-border">
                <SettingRow
                  label="OpenAI API key"
                  description={
                    <>
                      {t("settings.openAiDescription")}{" "}
                      <a
                        href="https://platform.openai.com/api-keys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-foreground"
                      >
                        Get key
                      </a>
                    </>
                  }
                  controlClassName="lg:min-w-[320px] lg:max-w-[420px]"
                  control={
                    <div className="flex gap-2">
                      <Input
                        type={showOpenaiKey ? "text" : "password"}
                        placeholder="sk-..."
                        value={showOpenaiKey ? openaiKey : maskKey(openaiKey)}
                        onChange={(e) => setOpenaiKeyState(e.target.value)}
                        onFocus={() => setShowOpenaiKey(true)}
                        onBlur={() => setShowOpenaiKey(false)}
                        className="flex-1"
                      />
                      <Button onClick={handleSaveOpenaiKey}>{t("common.save")}</Button>
                    </div>
                  }
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("settings.accountBackup")}
                controlClassName="lg:min-w-0 lg:max-w-none"
                control={
                  <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                    <Button variant="outline" onClick={handleExportAccount}>
                      {t("settings.exportAccount")}
                    </Button>
                    <Button variant="secondary" onClick={handleRestoreAccountClick}>
                      {t("settings.restoreAccount")}
                    </Button>
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Danger Zone */}
        <Card className={`${SETTINGS_CARD_CLASSNAME} border-destructive/40`}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <div className="divide-y divide-border">
              <SettingRow
                label={t("settings.clearAllData")}
                description={t("settings.dangerDescription")}
                controlClassName="lg:min-w-0 lg:max-w-none"
                control={
                  <div className="flex justify-start lg:justify-end">
                    <Button variant="destructive" onClick={handleClearAllData}>
                      {t("settings.clearAllData")}
                    </Button>
                  </div>
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Local-only performance diagnostics — intentionally kept out of the main UI. */}
        <Card className={SETTINGS_CARD_CLASSNAME}>
          <CardContent className={SETTINGS_CARD_CONTENT_CLASSNAME}>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-4 py-3 text-left"
              aria-expanded={diagnosticsOpen}
              aria-controls="whisper-diagnostics-log"
              onClick={handleDiagnosticsToggle}
            >
              <span className="min-w-0 space-y-1">
                <span className="block text-sm font-medium">{t("settings.diagnostics")}</span>
                <span className="block text-sm text-muted-foreground">
                  {t("settings.diagnosticsDescription")}
                </span>
              </span>
              <ChevronDown
                className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                  diagnosticsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {diagnosticsOpen && (
              <div id="whisper-diagnostics-log" className="space-y-3 border-t border-border pt-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refreshWhisperDiagnostics()}
                    disabled={diagnosticsLoading}
                  >
                    <RefreshCw className={`size-4 ${diagnosticsLoading ? "animate-spin" : ""}`} />
                    {t("common.refresh")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyDiagnostics()}
                    disabled={whisperDiagnostics.length === 0}
                  >
                    <Copy className="size-4" />
                    {t("common.copy")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleClearDiagnostics()}
                    disabled={whisperDiagnostics.length === 0}
                  >
                    <Trash2 className="size-4" />
                    {t("settings.clearDiagnostics")}
                  </Button>
                </div>

                <div
                  role="log"
                  aria-label={t("settings.diagnostics")}
                  className="max-h-64 overflow-y-auto rounded-lg border bg-muted/30 p-3 font-mono text-xs leading-relaxed"
                >
                  {diagnosticsLoading && whisperDiagnostics.length === 0 ? (
                    <p className="text-muted-foreground">{t("app.loading")}</p>
                  ) : whisperDiagnostics.length === 0 ? (
                    <p className="text-muted-foreground">{t("settings.diagnosticsEmpty")}</p>
                  ) : (
                    <div className="space-y-2">
                      {whisperDiagnostics.map((entry, index) => (
                        <p
                          key={`${entry.timestamp_ms}-${index}`}
                          className="break-words border-b border-border/60 pb-2 last:border-0 last:pb-0"
                        >
                          {formatDiagnosticEntry(entry)}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
