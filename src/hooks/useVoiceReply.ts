import { useCallback, useState } from "react";
import { speak } from "@/services/tts";
import type { Message } from "@/types";

// Keep the complete reply in history, but withhold it from the voice transcript
// until the first decoded segment starts. Text mode always uses full history.
export function useVoiceReply(
  messages: Message[],
  available: boolean,
  setAmplitude: (value: number) => void,
  setShowCaptions: (show: boolean) => void
) {
  const [pending, setPending] = useState<string | null>(null);
  const playReply = useCallback(async (message: Message) => {
    if (!available) {
      setShowCaptions(true);
      return;
    }

    setPending(message.id);
    let started = false;
    const reveal = () => setPending(id => id === message.id ? null : id);
    try {
      await speak(message.content, {
        onAmplitude: setAmplitude,
        onStart: () => {
          started = true;
          reveal();
        },
      });
    } catch {
      setShowCaptions(true);
    } finally {
      if (!started) {
        reveal();
        setShowCaptions(true);
      }
    }
  }, [available, setAmplitude, setShowCaptions]);

  const transcript = pending ? messages.filter(m => m.id !== pending) : messages;
  return { playReply, transcript };
}
