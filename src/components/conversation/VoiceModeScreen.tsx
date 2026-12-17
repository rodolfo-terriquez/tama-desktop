import { useVoiceReply } from "@/hooks/useVoiceReply";
import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { ShadowModeScreen } from "@/components/conversation/ShadowModeScreen";
import { PushToTalkControl } from "@/components/conversation/PushToTalkControl";
import { VoiceVisualizer } from "@/components/conversation/VoiceVisualizer";
import { TranscriptBubbles } from "@/components/conversation/TranscriptBubbles";
import { MessageBubble } from "@/components/conversation/MessageBubble";
import { SpeechRateControl } from "@/components/conversation/SpeechRateControl";
import { BrailleLoader } from "@/components/ui/braille-loader";
import { localizeScenario } from "@/data/scenarios";
import { useVADRecorder } from "@/hooks/useVADRecorder";
import { usePushToTalkHotkey } from "@/hooks/usePushToTalkHotkey";
import { useI18n } from "@/i18n";
import {
  buildShadowPreviewSenseiViewContext,
  buildScenarioConversationSenseiViewContext,
  buildScenarioPreviewSenseiViewContext,
} from "@/services/sensei-context";
import { shadowScriptHasRequiredMetadata } from "@/services/shadow";
import {
  getEnglishVoiceDisplayName,
  initializeTTS,
  speak,
  stopCurrentAudio,
  getStoredEngineType,
} from "@/services/tts";
import { getTranscriptionEngine } from "@/services/transcription";
import { getVoiceInputMode } from "@/services/voice-input";
import { buildScenarioPrompt, generateShadowScript, sendMessage, sendMessageWithTools } from "@/services/claude";
import { getShadowScript, getUserProfile, saveShadowScript } from "@/services/storage";
import type { Message, Scenario, ScenarioRunMode, SenseiViewContext, ShadowScript, UserProfile } from "@/types";
import { v4 as uuidv4 } from "uuid";
import { Loader2, ArrowUp, Mic, Keyboard, LogOut, RefreshCcw } from "lucide-react";

type InputMode = "voice" | "text";

type ConversationState =
  | "idle"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking";

// Rust VAD emits a chunk after 800 ms of silence. This additional window treats
// that event as a possible pause instead of immediately ending the learner's turn.
const VOICE_CONTINUATION_GRACE_MS = 1200;

interface VoiceModeScreenProps {
  scenario: Scenario;
  onEndSession?: (messages: Message[], scenario: Scenario) => void;
  onContextChange?: (context: SenseiViewContext) => void;
}

export function VoiceModeScreen({ scenario, onEndSession, onContextChange }: VoiceModeScreenProps) {
  const { locale, t } = useI18n();
  const localizedScenario = localizeScenario(scenario, locale);
  const [messages, setMessages] = useState<Message[]>([]);
  const [started, setStarted] = useState(false);
  const [runMode, setRunMode] = useState<ScenarioRunMode>("conversation");
  const [inputMode, setInputMode] = useState<InputMode>("voice");
  const [voiceInputMode] = useState(getVoiceInputMode);
  const [conversationState, setConversationState] = useState<ConversationState>("idle");
  const [amplitude, setAmplitude] = useState(0);
  const [ttsStatus, setTtsStatus] = useState<{
    available: boolean;
    speakerName: string;
    checked: boolean;
  }>({ available: false, speakerName: "", checked: false });
  const [error, setError] = useState<string | null>(null);
  const [showCaptions, setShowCaptions] = useState(false);
  const { playReply, transcript } = useVoiceReply(messages, ttsStatus.available, setAmplitude, setShowCaptions);
  const voiceSession = useRef(0);
  useEffect(() => () => {
    voiceSession.current++;
    stopCurrentAudio();
  }, []);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [detailsExpanded, setDetailsExpanded] = useState(!scenario.isCustom);
  const [isLoading, setIsLoading] = useState(false);
  const [isShadowLoading, setIsShadowLoading] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [shadowScript, setShadowScript] = useState<ShadowScript | null>(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [textComposerHeight, setTextComposerHeight] = useState(0);

  const messagesRef = useRef<Message[]>([]);
  const sessionEndedRef = useRef(false);
  const conversationStateRef = useRef<ConversationState>("idle");
  const voiceTurnInFlightRef = useRef(false);
  const voiceSpeechActiveRef = useRef(false);
  const pendingVoiceTranscriptPartsRef = useRef<string[]>([]);
  const pendingVoiceTranscriptionsRef = useRef(0);
  const voiceContinuationElapsedRef = useRef(false);
  const voiceContinuationTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textComposerRef = useRef<HTMLFormElement>(null);
  // Refs for VAD controls so handlers can call them synchronously without waiting for state/effect cycle
  const pauseVADRef = useRef<() => void>(() => {});
  const resumeVADRef = useRef<() => void>(() => {});
  const getStartVADOptions = useCallback(
    () => ({
      requireWhisperLoaded: getTranscriptionEngine() === "local",
    }),
    []
  );

  const clearVoiceContinuationTimer = useCallback(() => {
    if (voiceContinuationTimerRef.current !== null) {
      window.clearTimeout(voiceContinuationTimerRef.current);
      voiceContinuationTimerRef.current = null;
    }
  }, []);

  const resetPendingVoiceTurn = useCallback(() => {
    clearVoiceContinuationTimer();
    voiceSpeechActiveRef.current = false;
    pendingVoiceTranscriptPartsRef.current = [];
    pendingVoiceTranscriptionsRef.current = 0;
    voiceContinuationElapsedRef.current = false;
    voiceTurnInFlightRef.current = false;
  }, [clearVoiceContinuationTimer]);

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { conversationStateRef.current = conversationState; }, [conversationState]);
  useEffect(() => {
    getUserProfile().then(setUserProfile).catch(console.error);
  }, []);

  useEffect(() => {
    setDetailsExpanded(!scenario.isCustom);
    setRunMode("conversation");
    setStarted(false);
    setMessages([]);
    setConversationState("idle");
    setInputMode("voice");
    setError(null);
    setShowCaptions(false);
    setSpeakingMessageId(null);
    setShadowScript(null);
    setDraftMessage("");
    sessionEndedRef.current = false;
    resetPendingVoiceTurn();
  }, [resetPendingVoiceTurn, scenario.id, scenario.isCustom]);

  useEffect(() => clearVoiceContinuationTimer, [clearVoiceContinuationTimer]);

  useEffect(() => {
    getShadowScript(scenario.id)
      .then((loadedScript) => {
        setShadowScript(
          loadedScript && shadowScriptHasRequiredMetadata(loadedScript)
            ? loadedScript
            : null
        );
      })
      .catch((err) => {
        console.error("Failed to load shadow script:", err);
        setShadowScript(null);
      });
  }, [scenario.id]);

  useEffect(() => {
    if (!started) {
      if (runMode === "shadow") {
        onContextChange?.(
          buildShadowPreviewSenseiViewContext({
            scenario,
            locale,
            level: userProfile?.jlpt_level,
            ttsStatus: !ttsStatus.checked ? "checking" : ttsStatus.available ? "available" : "unavailable",
            shadowScript,
          })
        );
      } else {
        onContextChange?.(
          buildScenarioPreviewSenseiViewContext({
            scenario,
            locale,
            level: userProfile?.jlpt_level,
            vocabReviewEnabled: userProfile?.include_flashcard_vocab_in_conversations,
            ttsStatus: !ttsStatus.checked ? "checking" : ttsStatus.available ? "available" : "unavailable",
          })
        );
      }
      return;
    }

    if (runMode === "shadow") {
      return;
    }

    onContextChange?.(
      buildScenarioConversationSenseiViewContext({
        scenario,
        locale,
        inputMode,
        conversationState,
        started,
        messages,
      })
    );
  }, [conversationState, inputMode, locale, messages, onContextChange, runMode, scenario, shadowScript, started, ttsStatus.available, ttsStatus.checked, userProfile]);

  useEffect(() => {
    async function checkTTS() {
      try {
        const result = await initializeTTS();
        setTtsStatus({ available: result.available, speakerName: result.speakerName, checked: true });
      } catch {
        setTtsStatus({ available: false, speakerName: "", checked: true });
      }
    }
    checkTTS();
  }, []);

  const generateAndPersistShadowScript = useCallback(
    async (forceRegenerate: boolean): Promise<ShadowScript> => {
      if (!forceRegenerate && shadowScript && shadowScriptHasRequiredMetadata(shadowScript)) {
        return shadowScript;
      }

      const profile = userProfile || (await getUserProfile());
      const generated = await generateShadowScript(
        scenario,
        profile.jlpt_level,
        profile.response_length,
        { name: profile.name, age: profile.age, aboutYou: profile.aboutYou }
      );

      const nextScript: ShadowScript = {
        id: crypto.randomUUID(),
        scenarioId: scenario.id,
        generatedAt: new Date().toISOString(),
        turns: generated.turns,
        focusPhrases: generated.focusPhrases,
      };

      await saveShadowScript(nextScript);
      setShadowScript(nextScript);
      return nextScript;
    },
    [scenario, shadowScript, userProfile]
  );

  const handleStartShadow = useCallback(
    async (forceRegenerate: boolean = false) => {
      setError(null);
      setIsShadowLoading(true);

      try {
        await generateAndPersistShadowScript(forceRegenerate);
        setRunMode("shadow");
        setStarted(true);
      } catch (err) {
        console.error("Error preparing shadow session:", err);
        setError(err instanceof Error ? err.message : t("shadow.generateFailed"));
      } finally {
        setIsShadowLoading(false);
      }
    },
    [generateAndPersistShadowScript, t]
  );

  useEffect(() => {
    if (inputMode === "text") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, inputMode, textComposerHeight]);

  useEffect(() => {
    if (inputMode !== "text" || !textComposerRef.current) {
      return;
    }

    const composer = textComposerRef.current;
    const updateHeight = () => setTextComposerHeight(composer.getBoundingClientRect().height);
    updateHeight();

    const resizeObserver = new ResizeObserver(updateHeight);
    resizeObserver.observe(composer);

    return () => resizeObserver.disconnect();
  }, [inputMode]);

  // --- Shared send logic ---
  const sendAndRespond = useCallback(
    async (text: string): Promise<{ response: string; assistantMessage: Message } | undefined> => {
      if (!text.trim()) return undefined;

      setError(null);
      setIsLoading(true);

      const userMessage: Message = {
        id: uuidv4(),
        role: "user",
        content: text.trim(),
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage]);

      try {
        const includeFlashcardVocab = userProfile?.include_flashcard_vocab_in_conversations ?? true;
        const systemPrompt = buildScenarioPrompt(
          scenario,
          userProfile?.jlpt_level || "N5",
          userProfile?.auto_adjust_level || false,
          "Continue the conversation in character.",
          userProfile?.response_length || "natural",
          { name: userProfile?.name, age: userProfile?.age, aboutYou: userProfile?.aboutYou },
          includeFlashcardVocab
        );

        const allMessages = [...messagesRef.current, userMessage];
        const response = includeFlashcardVocab
          ? await sendMessageWithTools(allMessages, systemPrompt)
          : await sendMessage(allMessages, systemPrompt);

        if (sessionEndedRef.current) return undefined;

        const assistantMessage: Message = {
          id: uuidv4(),
          role: "assistant",
          content: response,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);

        return { response, assistantMessage };
      } catch (err) {
        if (sessionEndedRef.current) return undefined;
        const errMsg = err instanceof Error ? err.message : "Failed to process";
        const friendlyMsg = errMsg.includes("No text content")
          ? t("scenario.aiNoText")
          : errMsg;
        setError(friendlyMsg);
        setTimeout(() => setError(null), 5000);
        return undefined;
      } finally {
        setIsLoading(false);
      }
    },
    [scenario, t, userProfile]
  );

  const respondToVoiceTurn = useCallback(
    async (transcript: string) => {
      const session = voiceSession.current;
      try {
        const result = await sendAndRespond(transcript);
        if (session !== voiceSession.current) return;
        if (sessionEndedRef.current) return;

        if (result && ttsStatus.available) {
          conversationStateRef.current = "speaking";
          setConversationState("speaking");
          await playReply(result.assistantMessage);
          // Let the last audio clear before resuming automatic capture.
          if (voiceInputMode === "automatic") await new Promise(r => setTimeout(r, 600));
        } else if (result) {
          setShowCaptions(true);
        }
      } finally {
        if (session === voiceSession.current && !sessionEndedRef.current) {
          voiceTurnInFlightRef.current = false;
          setAmplitude(0);
          resumeVADRef.current();
          conversationStateRef.current = "listening";
          setConversationState("listening");
        }
      }
    },
    [playReply, sendAndRespond, ttsStatus.available, voiceInputMode]
  );

  const finalizePendingVoiceTurn = useCallback(() => {
    if (
      sessionEndedRef.current ||
      voiceTurnInFlightRef.current ||
      voiceSpeechActiveRef.current ||
      !voiceContinuationElapsedRef.current ||
      pendingVoiceTranscriptionsRef.current > 0
    ) {
      return;
    }

    clearVoiceContinuationTimer();
    voiceContinuationElapsedRef.current = false;

    const transcript = pendingVoiceTranscriptPartsRef.current.join("").trim();
    pendingVoiceTranscriptPartsRef.current = [];

    if (!transcript) {
      conversationStateRef.current = "listening";
      setConversationState("listening");
      return;
    }

    // Only the settled, combined learner turn is allowed to reach the model.
    voiceTurnInFlightRef.current = true;
    pauseVADRef.current();
    conversationStateRef.current = "thinking";
    setConversationState("thinking");
    void respondToVoiceTurn(transcript);
  }, [clearVoiceContinuationTimer, respondToVoiceTurn]);

  const scheduleVoiceTurnFinalization = useCallback(() => {
    clearVoiceContinuationTimer();
    voiceContinuationElapsedRef.current = false;
    voiceContinuationTimerRef.current = window.setTimeout(() => {
      voiceContinuationTimerRef.current = null;
      voiceContinuationElapsedRef.current = true;
      finalizePendingVoiceTurn();
    }, VOICE_CONTINUATION_GRACE_MS);
  }, [clearVoiceContinuationTimer, finalizePendingVoiceTurn]);

  const handleVoiceTranscription = useCallback((transcript: string) => {
    if (sessionEndedRef.current || voiceTurnInFlightRef.current) return;

    const trimmed = transcript.trim();
    if (trimmed) {
      pendingVoiceTranscriptPartsRef.current.push(trimmed);
    }
  }, []);

  // --- Text submit handler ---
  const handleTextSubmit = useCallback(
    async (text: string) => {
      const result = await sendAndRespond(text);
      if (result && ttsStatus.available) {
        setSpeakingMessageId(result.assistantMessage.id);
        try {
          await speak(result.response);
        } catch (err) {
          console.error("TTS error:", err);
        } finally {
          setSpeakingMessageId(null);
        }
      }
    },
    [sendAndRespond, ttsStatus.available]
  );

  const {
    isListening,
    isSpeaking: userIsSpeaking,
    isLoading: vadLoading,
    error: vadError,
    start: startVAD,
    stop: stopVAD,
    pause: pauseVAD,
    resume: resumeVAD,
    isPushToTalkActive,
    isPushToTalkFinalizing,
    beginPushToTalk,
    endPushToTalk,
  } = useVADRecorder({
    recordingMode: voiceInputMode,
    onSpeechStart: () => {
      voiceSpeechActiveRef.current = true;
      voiceContinuationElapsedRef.current = false;
      clearVoiceContinuationTimer();

      if (conversationStateRef.current === "speaking") {
        stopCurrentAudio();
        conversationStateRef.current = "listening";
        setConversationState("listening");
      } else if (!voiceTurnInFlightRef.current) {
        conversationStateRef.current = "listening";
        setConversationState("listening");
      }
    },
    onSpeechEnd: () => {
      voiceSpeechActiveRef.current = false;
      conversationStateRef.current = "transcribing";
      setConversationState("transcribing");

      if (voiceInputMode === "push-to-talk") {
        voiceContinuationElapsedRef.current = true;
      } else {
        scheduleVoiceTurnFinalization();
      }
    },
    onSpeechCancelled: () => {
      voiceSpeechActiveRef.current = false;
      if (
        pendingVoiceTranscriptPartsRef.current.length > 0 ||
        pendingVoiceTranscriptionsRef.current > 0
      ) {
        if (voiceInputMode === "push-to-talk") {
          voiceContinuationElapsedRef.current = true;
          finalizePendingVoiceTurn();
        } else {
          scheduleVoiceTurnFinalization();
        }
      } else if (!voiceTurnInFlightRef.current) {
        conversationStateRef.current = "listening";
        setConversationState("listening");
      }
    },
    onTranscriptionStart: () => {
      pendingVoiceTranscriptionsRef.current += 1;
      if (!voiceTurnInFlightRef.current) {
        conversationStateRef.current = "transcribing";
        setConversationState("transcribing");
      }
    },
    onTranscription: handleVoiceTranscription,
    onTranscriptionSettled: () => {
      pendingVoiceTranscriptionsRef.current = Math.max(
        0,
        pendingVoiceTranscriptionsRef.current - 1
      );
      finalizePendingVoiceTurn();
    },
    onAmplitude: setAmplitude,
    onError: (message) => {
      setError(message);
      if (
        !sessionEndedRef.current &&
        !voiceTurnInFlightRef.current &&
        !voiceSpeechActiveRef.current
      ) {
        conversationStateRef.current = "listening";
        setConversationState("listening");
      }
    },
  });

  const pushToTalkDisabled =
    conversationState !== "listening" || !isListening || isPushToTalkFinalizing;

  usePushToTalkHotkey({
    enabled: inputMode === "voice" && started && voiceInputMode === "push-to-talk",
    disabled: pushToTalkDisabled,
    onPressStart: () => void beginPushToTalk(),
    onPressEnd: () => void endPushToTalk(),
  });

  // Keep refs in sync so handlers can call pause/resume synchronously
  useEffect(() => { pauseVADRef.current = pauseVAD; }, [pauseVAD]);
  useEffect(() => { resumeVADRef.current = resumeVAD; }, [resumeVAD]);

  // Resume capture only after the current turn has fully returned to listening.
  // Speech-end and TTS transitions pause capture synchronously in their handlers.
  useEffect(() => {
    if (inputMode !== "voice" || !started) return;
    if (conversationState === "listening" && isListening) {
      resumeVAD();
    }
  }, [conversationState, inputMode, started, isListening, resumeVAD]);

  // --- Start session (always starts in voice mode) ---
  const handleStartConversation = useCallback(async () => {
    const session = voiceSession.current;
    resetPendingVoiceTurn();
    setRunMode("conversation");
    setStarted(true);
    setError(null);
    conversationStateRef.current = "thinking";
    setConversationState("thinking");

    try {
      const includeFlashcardVocab = userProfile?.include_flashcard_vocab_in_conversations ?? true;
      await startVAD(getStartVADOptions());
      if (session !== voiceSession.current || sessionEndedRef.current) return;
      pauseVADRef.current();

      const systemPrompt = buildScenarioPrompt(
        scenario,
        userProfile?.jlpt_level || "N5",
        userProfile?.auto_adjust_level || false,
        "Start the conversation with a natural greeting in Japanese. Keep it simple and welcoming.",
        userProfile?.response_length || "natural",
        { name: userProfile?.name, age: userProfile?.age, aboutYou: userProfile?.aboutYou },
        includeFlashcardVocab
      );

      const response = includeFlashcardVocab
        ? await sendMessageWithTools([], systemPrompt)
        : await sendMessage([], systemPrompt);

      const assistantMessage: Message = {
        id: uuidv4(),
        role: "assistant",
        content: response,
        timestamp: new Date().toISOString(),
      };
      // A late greeting must never replace a newer text-mode exchange.
      if (sessionEndedRef.current || session !== voiceSession.current) return;
      setMessages([assistantMessage]);

      if (ttsStatus.available) {
        // Pause VAD synchronously BEFORE speaking to prevent mic picking up TTS audio
        pauseVADRef.current();
        conversationStateRef.current = "speaking";
        setConversationState("speaking");
        await playReply(assistantMessage);
        if (voiceInputMode === "automatic") await new Promise(r => setTimeout(r, 600));
      } else {
        setShowCaptions(true);
      }

      if (session !== voiceSession.current || sessionEndedRef.current) return;
      setAmplitude(0);
      resumeVADRef.current();
      conversationStateRef.current = "listening";
      setConversationState("listening");
    } catch (err) {
      if (sessionEndedRef.current || session !== voiceSession.current) return;
      console.error("Error starting session:", err);
      await stopVAD();
      setError(err instanceof Error ? err.message : t("scenario.failedToStart"));
      setStarted(false);
      conversationStateRef.current = "idle";
      setConversationState("idle");
    }
  }, [playReply, voiceInputMode, getStartVADOptions, resetPendingVoiceTurn, scenario, t, ttsStatus.available, startVAD, stopVAD, userProfile]);

  // --- Mode switching ---
  const handleSwitchToText = useCallback(() => {
    voiceSession.current++;
    resetPendingVoiceTurn();
    pauseVAD();
    stopCurrentAudio();
    setInputMode("text");
    conversationStateRef.current = "idle";
    setConversationState("idle");
    setAmplitude(0);
  }, [pauseVAD, resetPendingVoiceTurn]);

  const handleSwitchToVoice = useCallback(async () => {
    setError(null);
    setInputMode("voice");
    conversationStateRef.current = "listening";
    setConversationState("listening");
    try {
      if (!isListening) {
        await startVAD(getStartVADOptions());
      } else {
        resumeVAD();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("scenario.failedToStart"));
      setInputMode("text");
      conversationStateRef.current = "idle";
      setConversationState("idle");
    }
  }, [getStartVADOptions, isListening, startVAD, resumeVAD, t]);

  // --- End session ---
  const endSession = useCallback(() => {
    sessionEndedRef.current = true;
    resetPendingVoiceTurn();
    stopVAD();
    stopCurrentAudio();
    if (onEndSession) {
      onEndSession(messages, scenario);
    }
  }, [messages, scenario, onEndSession, resetPendingVoiceTurn, stopVAD]);

  // ── Setup screen ──
  if (!started) {
    return (
      <div className="h-full overflow-y-auto p-4">
        <div className="mx-auto flex min-h-full w-full max-w-lg items-start justify-center py-4">
          <Card className="w-full">
            <CardHeader>
              <CardTitle className="text-center">
                {scenario.title_ja}
                <span className="block text-sm font-normal text-muted-foreground mt-1">
                  {localizedScenario.title}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-muted-foreground">{localizedScenario.description}</p>

              <div className="text-sm">
                <p><strong>{t("scenario.settingLabel")}</strong> {localizedScenario.setting}</p>
              </div>

              {scenario.isCustom && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setDetailsExpanded((prev) => !prev)}
                >
                  {detailsExpanded ? t("scenario.hideDetails") : t("scenario.showDetails")}
                </Button>
              )}

              {detailsExpanded && (
                <div className="text-sm space-y-2">
                  <p><strong>{t("scenario.partnerLabel")}</strong> {localizedScenario.character_role}</p>
                  <div>
                    <strong>{t("scenario.objectivesLabel")}</strong>
                    <ul className="list-disc list-inside mt-1">
                      {localizedScenario.objectives.map((obj, i) => (
                        <li key={i}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                  {scenario.custom_prompt && (
                    <div>
                      <strong>{t("scenario.structureLabel")}</strong>
                      <p className="mt-1 text-muted-foreground whitespace-pre-line text-xs bg-muted/50 rounded p-2">
                        {scenario.custom_prompt}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-xs">
                {userProfile && (
                  <>
                    <Badge
                      variant="accent"
                    >
                      {t("scenario.levelLabel", { level: userProfile.jlpt_level })}
                    </Badge>
                    {userProfile.include_flashcard_vocab_in_conversations && (
                      <Badge variant="review">
                        {t("scenario.vocabReviewOn")}
                      </Badge>
                    )}
                  </>
                )}
                {ttsStatus.checked && (
                  <Badge variant={ttsStatus.available ? "success" : "destructive-soft"}>
                    {ttsStatus.available
                      ? t("scenario.ttsVoice", { voice: getEnglishVoiceDisplayName(ttsStatus.speakerName) })
                      : t("scenario.ttsOffline", { engine: getStoredEngineType() === "irodori" ? "Irodori" : getStoredEngineType() === "voicevox" ? "VOICEVOX" : "SBV2" })}
                  </Badge>
                )}
              </div>

              {(vadError || error) && (
                <Alert variant="destructive">
                  <AlertDescription>{vadError || error}</AlertDescription>
                </Alert>
              )}

              <div className="flex overflow-hidden rounded-lg border">
                <button
                  type="button"
                  className={`flex-1 py-2 text-sm font-medium transition-colors ${
                    runMode === "conversation"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                  onClick={() => setRunMode("conversation")}
                >
                  {t("common.conversation")}
                </button>
                <button
                  type="button"
                  className={`flex-1 border-l py-2 text-sm font-medium transition-colors ${
                    runMode === "shadow"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                  onClick={() => setRunMode("shadow")}
                >
                  {t("shadow.modeLabel")}
                </button>
              </div>

              {runMode === "conversation" ? (
                <Button
                  onClick={handleStartConversation}
                  className="w-full"
                  size="lg"
                  disabled={!ttsStatus.checked || vadLoading}
                >
                  {t("scenario.startSession")}
                </Button>
              ) : (
                <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{t("shadow.previewTitle")}</p>
                    <p className="text-sm text-muted-foreground">{t("shadow.previewDescription")}</p>
                  </div>

                  {shadowScript && (
                    <div className="rounded-lg border bg-background px-3 py-2 text-sm">
                      <p className="font-medium">{t("shadow.cachedScriptReady")}</p>
                      <p className="mt-1 text-muted-foreground">
                        {t("shadow.cachedScriptMeta", {
                          turns: Math.max(1, Math.floor(shadowScript.turns.length / 2)),
                        })}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => void handleStartShadow(false)}
                      disabled={isShadowLoading}
                    >
                      {isShadowLoading
                        ? <Loader2 className="mr-1 size-4 animate-spin" />
                        : shadowScript
                          ? <RefreshCcw className="mr-1 size-4" />
                          : null}
                      {shadowScript ? t("shadow.replayScript") : t("shadow.startSession")}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void handleStartShadow(true)}
                      disabled={isShadowLoading}
                    >
                      {isShadowLoading ? <Loader2 className="mr-1 size-4 animate-spin" /> : <RefreshCcw className="mr-1 size-4" />}
                      {shadowScript ? t("shadow.regenerateScript") : t("shadow.generateScript")}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (runMode === "shadow" && shadowScript) {
    return (
      <ShadowModeScreen
        scenario={scenario}
        script={shadowScript}
        onRegenerateScript={() => generateAndPersistShadowScript(true)}
        onBackToPreview={() => {
          stopCurrentAudio();
          setStarted(false);
          setError(null);
          setRunMode("shadow");
        }}
        onContextChange={onContextChange}
      />
    );
  }

  // ── Voice mode ──
  if (inputMode === "voice") {
    const hasTranscript = showCaptions && transcript.length > 0;

    return (
      <div className="flex h-full flex-col max-w-3xl mx-auto overflow-hidden">
        {error && (
          <Alert variant="destructive" className="mx-4 mt-2 mb-0">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="relative flex-1 min-h-0 overflow-hidden">
          <div
            className={`pointer-events-none absolute inset-x-0 z-0 flex justify-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              hasTranscript ? "top-0" : "top-1/2 -translate-y-1/2"
            }`}
          >
            <div
              className={`transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                hasTranscript ? "-translate-y-[58%] scale-[1.78]" : "translate-y-0 scale-100"
              }`}
            >
              <VoiceVisualizer
                amplitude={amplitude}
                isSpeaking={conversationState === "speaking"}
                isListening={
                  conversationState === "listening" &&
                  isListening &&
                  (voiceInputMode === "automatic" || isPushToTalkActive)
                }
                isUserSpeaking={userIsSpeaking}
                isProcessing={conversationState === "transcribing" || conversationState === "thinking"}
                size={hasTranscript ? 168 : 120}
                blur={hasTranscript ? 16 : 3}
              />
            </div>
          </div>

          <div
            className={`relative z-10 flex h-full min-h-0 flex-col px-4 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              hasTranscript ? "pt-3 opacity-100" : "pt-10 opacity-0 pointer-events-none"
            }`}
          >
            <div className="flex-1 min-h-0">
              <TranscriptBubbles messages={transcript} visibleCount={4} />
            </div>
          </div>
        </div>

        {voiceInputMode === "push-to-talk" && (
          <PushToTalkControl
            active={isPushToTalkActive}
            finalizing={isPushToTalkFinalizing}
            disabled={pushToTalkDisabled}
            onPressStart={() => void beginPushToTalk()}
            onPressEnd={() => void endPushToTalk()}
          />
        )}

        <div className="flex flex-shrink-0 flex-wrap justify-center gap-3 px-4 py-3">
          <SpeechRateControl />
          {conversationState === "speaking" && (
            <Button variant="outline" size="sm" onClick={stopCurrentAudio}>
              {t("scenario.stopSpeech")}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setShowCaptions(!showCaptions)}>
            {showCaptions ? t("scenario.hideTranscript") : t("scenario.showTranscript")}
          </Button>
          <Button variant="ghost" size="sm" onClick={handleSwitchToText}>
            <Keyboard className="size-4 mr-1" />
            {t("scenario.textMode")}
          </Button>
          <Button variant="outline" size="sm" onClick={endSession}>
            {t("scenario.endConversation")}
          </Button>
        </div>
      </div>
    );
  }

  // ── Text mode ──
  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-background">
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1">
        <div className="relative flex min-h-0 flex-1 flex-col">
          {error && (
            <Alert variant="destructive" className="mx-4 mt-4 shrink-0">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <ScrollArea className="min-h-0 flex-1" hideScrollbar>
            <div
              className="space-y-4 px-4 pt-4"
              style={{ paddingBottom: textComposerHeight > 0 ? textComposerHeight + 28 : 144 }}
            >
              {messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  isSpeaking={message.id === speakingMessageId}
                  layout="sensei-like"
                />
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm text-muted-foreground">
                    <BrailleLoader className="text-[13px]" />
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </ScrollArea>

          <form
            ref={textComposerRef}
            onSubmit={(e) => {
              e.preventDefault();
              const value = draftMessage.trim();
              if (value) {
                void handleTextSubmit(value);
                setDraftMessage("");
              }
            }}
            className="absolute inset-x-3 bottom-3 z-20"
          >
            <div className="rounded-2xl border border-border/80 bg-background/95 px-3 pt-2.5 pb-2 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85">
              <Textarea
                name="textInput"
                placeholder={t("scenario.typeInJapanese")}
                disabled={isLoading}
                value={draftMessage}
                onChange={(event) => setDraftMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    const value = draftMessage.trim();
                    if (value && !isLoading) {
                      void handleTextSubmit(value);
                      setDraftMessage("");
                    }
                  }
                }}
                className="min-h-[56px] resize-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
              />
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleSwitchToVoice}
                    title={t("scenario.switchToVoice")}
                    className="size-8 rounded-full"
                  >
                    <Mic className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={endSession}
                    title={t("scenario.endSession")}
                    className="size-8 rounded-full"
                  >
                    <LogOut className="size-4" />
                  </Button>
                </div>
                <Button
                  type="submit"
                  disabled={isLoading || !draftMessage.trim()}
                  size="icon"
                  title={t("scenario.send")}
                  className="size-9 shrink-0 rounded-full"
                >
                  <ArrowUp className="size-4" />
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
