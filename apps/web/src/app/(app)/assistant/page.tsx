"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import type { ApiSuccess, AssistantAnswer, RecipeSummary } from "@tadka/contracts";
import { Icon } from "../../../components/icon";
import { createApiClient } from "../../../lib/api";
import { getAccessToken } from "../../../lib/cognito";
import { isGuestMode } from "../../../lib/guest-mode";
import styles from "./page.module.css";

const api = createApiClient(getAccessToken);
const suggestedQuestions = [
  "What ingredients are added in the video?",
  "How does the speaker describe this step?",
  "What does the video show at this point?",
];

type ChatMessage = { question: string; answer: AssistantAnswer };
type BrowserSpeechResult = Event & { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type BrowserSpeechRecognition = {
  lang: string;
  onresult: ((event: BrowserSpeechResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function recordingWav(pcm: Uint8Array) {
  const buffer = new ArrayBuffer(44 + pcm.length);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + pcm.length, true); write(8, "WAVE");
  write(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, pcm.length, true);
  new Uint8Array(buffer, 44).set(pcm);
  return new Blob([buffer], { type: "audio/wav" });
}

export default function AssistantPage() {
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [loadingRecipes, setLoadingRecipes] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakAnswers, setSpeakAnswers] = useState(true);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);
  const [microphoneId, setMicrophoneId] = useState("");
  const [inputLevel, setInputLevel] = useState(0);
  const stopRecording = useRef<(() => void) | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const unmounted = useRef(false);
  useEffect(() => { unmounted.current = false; return () => { unmounted.current = true; stopRecording.current?.(); player.current?.pause(); }; }, []);
  useEffect(() => () => { if (recordingUrl) URL.revokeObjectURL(recordingUrl); }, [recordingUrl]);

  async function recordQuestion() {
    if (recording) { stopRecording.current?.(); return; }
    setError("");
    if (isGuestMode()) {
      const speechWindow = window as Window & { SpeechRecognition?: BrowserSpeechRecognitionConstructor; webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor };
      const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
      if (!SpeechRecognition) { setError("Voice input is unavailable in this browser. Type your question instead."); return; }
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = "hi-IN";
        recognition.onresult = (event) => {
          const transcript = event.results[0]?.[0]?.transcript.trim() ?? "";
          if (!transcript) { setError("No speech was detected. Please try again."); return; }
          setDraft(transcript);
          setTranscribing(true);
          void submitQuestion(transcript, selectedRecipeId).finally(() => setTranscribing(false));
        };
        recognition.onerror = () => setError("Could not recognize speech. Check microphone permissions and try again.");
        recognition.onend = () => { setRecording(false); stopRecording.current = null; };
        stopRecording.current = () => recognition.stop();
        setRecording(true);
        recognition.start();
      } catch { setRecording(false); setError("Could not start voice input. Check microphone permissions and try again."); }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: microphoneId ? { deviceId: { exact: microphoneId } } : true });
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicrophones(devices.filter((device) => device.kind === "audioinput"));
      setMicrophoneId(stream.getAudioTracks()[0]?.getSettings().deviceId ?? microphoneId);
      const context = new AudioContext();
      await context.resume();
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const levels = new Float32Array(analyser.fftSize);
      const meter = window.setInterval(() => {
        analyser.getFloatTimeDomainData(levels);
        let peak = 0;
        for (const sample of levels) peak = Math.max(peak, Math.abs(sample));
        setInputLevel(Math.min(100, Math.round(peak * 400)));
      }, 150);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const chunks: Float32Array[] = [];
      source.connect(processor); processor.connect(context.destination);
      processor.onaudioprocess = (event) => chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
      setRecording(true);
      const timer = window.setTimeout(() => stopRecording.current?.(), 20000);
      stopRecording.current = () => {
        stopRecording.current = null; clearTimeout(timer); clearInterval(meter); processor.disconnect(); analyser.disconnect(); source.disconnect();
        stream.getTracks().forEach((track) => track.stop()); void context.close();
        if (unmounted.current) return;
        setRecording(false);
        setInputLevel(0);
        const length = chunks.reduce((n, chunk) => n + chunk.length, 0);
        const samples = new Float32Array(length); let offset = 0;
        for (const chunk of chunks) { samples.set(chunk, offset); offset += chunk.length; }
        const count = Math.min(320000, Math.floor(samples.length * 16000 / context.sampleRate));
        if (!count) { setError("No audio was recorded. Check your microphone and try again."); return; }
        const pcm = new Uint8Array(count * 2); const view = new DataView(pcm.buffer);
        for (let i = 0; i < count; i++) {
          const sample = Math.max(-1, Math.min(1, samples[Math.floor(i * context.sampleRate / 16000)] ?? 0));
          view.setInt16(i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
        }
        setRecordingUrl(URL.createObjectURL(recordingWav(pcm)));
        let binary = ""; for (let i = 0; i < pcm.length; i += 8192) binary += String.fromCharCode(...pcm.subarray(i, i + 8192));
        setTranscribing(true);
        void api<ApiSuccess<{ transcript: string }>>(`/recipes/${encodeURIComponent(selectedRecipeId)}/assistant`, {
          method: "POST", body: JSON.stringify({ voiceAction: "transcribe", audio: btoa(binary) }),
        }).then((response) => {
          const transcript = response.data.transcript.trim();
          if (!transcript) { setError("No speech was detected. Check your microphone and try speaking again."); return; }
          setDraft(transcript);
          void submitQuestion(transcript, selectedRecipeId);
        }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not transcribe your question."))
          .finally(() => setTranscribing(false));
      };
    } catch { setError("Could not access your microphone. Check browser permissions and try again."); }
  }

  async function speak(text: string, recipeId: string) {
    try {
      if (isGuestMode()) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
        return;
      }
      const response = await api<ApiSuccess<{ audio: string }>>(`/recipes/${encodeURIComponent(recipeId)}/assistant`, {
        method: "POST", body: JSON.stringify({ voiceAction: "synthesize", text }),
      });
      player.current?.pause();
      const audio = new Audio(`data:audio/mpeg;base64,${response.data.audio}`); player.current = audio;
      await audio.play();
    } catch { setError("The answer is available as text, but audio playback failed."); }
  }
  const conversationRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const selectedRecipe = recipes.find((recipe) => recipe.id === selectedRecipeId);

  useEffect(() => {
    let active = true;
    api<ApiSuccess<RecipeSummary[]>>("/recipes?view=summary&page=1&pageSize=50")
      .then((response) => {
        if (!active) return;
        setRecipes(response.data);
        setSelectedRecipeId(response.data[0]?.id ?? "");
      })
      .catch((cause: unknown) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : "Could not load your recipes.");
      })
      .finally(() => { if (active) setLoadingRecipes(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const container = conversationRef.current;
    if (container) container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  function selectRecipe(recipeId: string) {
    setSelectedRecipeId(recipeId);
    setMessages([]);
    setDraft("");
    setError("");
  }

  async function ask(event?: FormEvent) {
    event?.preventDefault();
    const question = draft.trim();
    if (!question || !selectedRecipeId || busy || recording || transcribing) return;
    await submitQuestion(question, selectedRecipeId);
  }

  async function submitQuestion(question: string, recipeId: string) {
    setBusy(true);
    setError("");
    try {
      const response = await api<ApiSuccess<AssistantAnswer>>(
        `/recipes/${encodeURIComponent(recipeId)}/assistant`,
        { method: "POST", body: JSON.stringify({ question }) },
      );
      setMessages((current) => [...current, { question, answer: response.data }]);
      setDraft("");
      if (speakAnswers) void speak(response.data.answer, recipeId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not answer from this recipe's video.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void ask();
    }
  }

  return (
    <section className={styles.page}>
      {loadError && <p className={styles.errorBanner} role="alert">{loadError}</p>}

      {!loadingRecipes && recipes.length === 0 && !loadError ? (
        <section className={styles.emptyState}>
          <div className={styles.emptyIcon}><Icon name="book" size={32} /></div>
          <h2>Your assistant needs a recipe to start</h2>
          <p>Save a recipe first. Then you can ask Tadka about its recorded speech and video.</p>
          <Link className={styles.primaryButton} href="/cookbook">Open My Cookbook <Icon name="arrow" size={17} /></Link>
        </section>
      ) : (
        <div className={styles.workspace}>
          <div className={styles.chatColumn}>
          <div className={styles.columnHeading}>
            <h2>Conversational AI</h2>
            <p>Ask about details from your selected recipe video.</p>
          </div>
          <section className={styles.chatPanel} aria-label="Conversation with Tadka AI">
            <div className={styles.chatHeader}>
              <div className={styles.assistantMark}><Icon name="sparkles" size={21} /></div>
              <div><h2>Chat with Tadka</h2><p>Answers grounded in recipe evidence</p></div>
              {selectedRecipe && <span className={styles.contextBadge}><Icon name="book" size={15} /> {selectedRecipe.title}</span>}
            </div>

            <div className={styles.conversation} ref={conversationRef} aria-live="polite">
              <div className={styles.welcomeRow}>
                <div className={styles.assistantMark}><Icon name="sparkles" size={19} /></div>
                <div className={styles.assistantBubble}>
                  <span className={styles.speaker}>Tadka AI Assistant</span>
                  <p>Hi! Choose a recipe and ask me about its video. I’ll look at what the contributor said first, then check the relevant video details if needed. If the evidence doesn’t answer it, I’ll tell you.</p>
                </div>
              </div>

              {messages.map(({ question, answer }, index) => (
                <div className={styles.exchange} key={`${index}-${question}`}>
                  <div className={styles.userBubble}>{question}</div>
                  <div className={styles.answerRow}>
                    <div className={styles.assistantMark}><Icon name="sparkles" size={19} /></div>
                    <div className={styles.assistantBubble}>
                      <span className={styles.speaker}>Tadka AI Assistant</span>
                      <p>{answer.answer}</p>
                      {answer.sources.length > 0 && (
                        <details className={styles.sources}>
                          <summary>Evidence used <span>{answer.sources.length}</span></summary>
                          <ul>{answer.sources.map((source, sourceIndex) => (
                            <li key={`${"evidence_id" in source ? source.evidence_id : source.item_id}-${sourceIndex}`}>
                              {source.kind === "recipe_field" ? <>
                                <strong>{source.label} · {source.field.replaceAll("_", " ")}</strong>
                                <p>{source.value}</p>
                                {source.provenance && <small>Source: {source.provenance.replaceAll("_", " ")}{source.certainty && ` · ${source.certainty}`}</small>}
                                {source.rationale && <p>{source.rationale}</p>}
                              </> : <>
                                <strong>{source.kind === "speech" ? "Contributor speech" : "Video check"}</strong>
                                {source.timestamp && <small> · {formatTime(source.timestamp.startSeconds)}–{formatTime(source.timestamp.endSeconds)}</small>}
                                {source.speech_start !== undefined && source.speech_end !== undefined && <small> · {formatTime(source.speech_start)}–{formatTime(source.speech_end)}</small>}
                                {source.observation && <p>{source.observation}</p>}
                                {source.status === "insufficient_evidence" && <small>Not enough visual evidence</small>}
                              </>}
                            </li>
                          ))}</ul>
                        </details>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {busy && <div className={styles.answerRow} role="status"><div className={styles.assistantMark}><Icon name="sparkles" size={19} /></div><div className={`${styles.assistantBubble} ${styles.thinking}`}><span className={styles.speaker}>Checking the recipe evidence</span><span className={styles.dots}><i /><i /><i /></span></div></div>}
              {error && <p className={styles.errorMessage} role="alert">{error}</p>}
            </div>

            {messages.length === 0 && selectedRecipe && (
              <div className={styles.suggestions}>
                <span>Try asking</span>
                {suggestedQuestions.map((question) => <button key={question} type="button" onClick={() => { setDraft(question); inputRef.current?.focus(); }}>{question}</button>)}
              </div>
            )}

            <label className={styles.voiceToggle}><input type="checkbox" checked={speakAnswers} onChange={(event) => setSpeakAnswers(event.target.checked)} /> Speak answers aloud</label>
            {microphones.length > 0 && <label className={styles.voiceToggle}>Microphone: <select value={microphoneId} disabled={recording || transcribing} onChange={(event) => setMicrophoneId(event.target.value)}>{microphones.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}</select></label>}
            {recording && <label className={styles.voiceToggle}>Microphone level: <meter min="0" max="100" value={inputLevel}>{inputLevel}%</meter></label>}
            <p role="status" aria-live="polite">{recording ? "Listening… Click Stop when you finish." : transcribing ? "Transcribing your question…" : ""}</p>
            {recordingUrl && <div className={styles.recordingPreview}><span>Latest recording</span><audio controls src={recordingUrl}>Your browser cannot play this recording.</audio><a href={recordingUrl} download="tadka-voice-question.wav">Download recording</a></div>}
            <form className={styles.composer} onSubmit={(event) => void ask(event)}>
              <textarea
                id="assistant-question"
                ref={inputRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={selectedRecipe ? `Ask about ${selectedRecipe.title}…` : "Choose a recipe to begin…"}
                aria-label="Your question for Tadka"
                maxLength={2000}
                disabled={!selectedRecipe || busy}
                rows={1}
              />
              <button className={styles.micButton} type="button" onClick={() => void recordQuestion()} disabled={!selectedRecipe || busy || transcribing} aria-label={recording ? "Stop recording" : "Speak your question"}>{recording ? "Stop" : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>}</button>
              <button type="submit" aria-label="Send question" disabled={!draft.trim() || !selectedRecipe || busy || recording || transcribing}><Icon name="arrow" size={20} /></button>
              <small>Enter to send · Shift + Enter for a new line</small>
            </form>
          </section>
          </div>

          <aside className={styles.sidePanel}>
            <h2>Recipe &amp; AI Insights</h2>
            <article className={styles.recipeCard}>
              <div className={styles.recipeHero}>
                <img src="/images/recipe-placeholder.png" alt="" />
                <div><span>RECIPE IN FOCUS</span><strong>{selectedRecipe?.title ?? "Choose a recipe"}</strong></div>
              </div>
              <div className={styles.recipeCardBody}>
                <label className={styles.recipePicker}>
                  <span>Select recipe</span>
                  <select
                    value={selectedRecipeId}
                    disabled={loadingRecipes || recipes.length === 0 || busy || recording || transcribing}
                    onChange={(event) => selectRecipe(event.target.value)}
                    aria-label="Choose a recipe to ask about"
                  >
                    {loadingRecipes && <option value="">Loading recipes…</option>}
                    {!loadingRecipes && recipes.length === 0 && <option value="">No saved recipes yet</option>}
                    {recipes.map((recipe) => <option value={recipe.id} key={recipe.id}>{recipe.title}</option>)}
                  </select>
                </label>
                <p>{selectedRecipe?.description || "Ask about the words, steps, or details visible in this recipe’s video."}</p>
                {selectedRecipe && <Link className={styles.recipeLink} href={`/recipes/${encodeURIComponent(selectedRecipe.id)}`}>Open recipe <Icon name="arrow" size={15} /></Link>}
              </div>
            </article>
            <section className={styles.guidanceCard}>
              <h3><Icon name="sparkles" size={18} /> AI evidence checks</h3>
              <ol>
                <li><span>1</span><p>Checks the contributor’s recorded words.</p></li>
                <li><span>2</span><p>Checks relevant video moments when visual evidence may help.</p></li>
                <li><span>3</span><p>Shows the evidence used and says when the video doesn’t make something clear.</p></li>
              </ol>
            </section>
            <p className={styles.privacyNote}><Icon name="book" size={17} /> Answers stay tied to this recipe’s recorded speech and video.</p>
          </aside>
        </div>
      )}
    </section>
  );
}
