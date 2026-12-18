"use client";
import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ApiSuccess, ContributorDetail, UploadIntentResponse, ProcessingJobResponse } from "@tadka/contracts";
import { clearRecipeCache, createApiClient } from "../../../lib/api";
import { getAccessToken } from "../../../lib/cognito";
import { isGuestMode } from "../../../lib/guest-mode";
import { Icon } from "../../../components/icon";
import { RecipeLabels } from "../../../components/recipe-labels";
import styles from "./page.module.css";
const maximumBytes = 2_000_000_000;
const api = createApiClient(getAccessToken);
type Stage = "idle" | "uploading" | "confirming" | "creating_job" | "processing" | "done";
function uploadToS3(intent: UploadIntentResponse, file: File, progress: (value: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", intent.uploadUrl);
    for (const [name, value] of Object.entries(intent.requiredHeaders)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress(Math.round((event.loaded / event.total) * 100)); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("The upload could not be completed. Please retry with a fresh upload link."));
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and retry."));
    xhr.onabort = () => reject(new Error("The upload was cancelled."));
    xhr.send(file);
  });
}
export default function PreserveRecipePage() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [error, setError] = useState("");
  const [contributors, setContributors] = useState<ContributorDetail[]>([]);
  const [contributor, setContributor] = useState("");
  const [loadingContributors, setLoadingContributors] = useState(true);
  const [creating, setCreating] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [assetId, setAssetId] = useState<string>();
  const [job, setJob] = useState<ProcessingJobResponse>();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [labels, setLabels] = useState<string[]>([]);
  const busy = stage === "uploading" || stage === "confirming" || stage === "creating_job" || stage === "processing";

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const all: ContributorDetail[] = [];
        let page = 1;
        while (true) {
          const result = await api<ApiSuccess<ContributorDetail[]>>(`/contributors?page=${page}&pageSize=50`);
          all.push(...result.data);
          if (!result.meta || all.length >= result.meta.total || result.data.length === 0) break;
          page++;
        }
          if (!cancelled) { setContributors(all); }
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : "Could not load contributors."); }
      finally { if (!cancelled) setLoadingContributors(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!job || job.status === "candidate_ready" || job.status === "failed") return;
    const jobId = job.id;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const result = await api<ApiSuccess<ProcessingJobResponse>>(`/jobs/${jobId}`);
        if (!cancelled) { setJob(result.data); setError(""); if (result.data.status === "candidate_ready") clearRecipeCache(); if (result.data.status === "candidate_ready" || result.data.status === "failed") setStage("done"); }
      } catch { if (!cancelled) setError("Could not refresh processing status. We’ll keep trying."); }
    }, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [job?.id, job?.status]);

  async function addContributor() {
    const displayName = newName.trim();
    if (!displayName) return setError("Enter a contributor name.");
    setCreating(true); setError("");
    try {
      const result = await api<ApiSuccess<ContributorDetail>>("/contributors", { method: "POST", body: JSON.stringify({ displayName }) });
      setContributors((current) => [...current, result.data]); setContributor(result.data.id); setNewName(""); setShowCreate(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create contributor."); }
    finally { setCreating(false); }
  }
  async function start() {
    if (!file || busy) return;
    setError("");
    try {
      if (isGuestMode()) {
        setStage("creating_job");
        setUploadProgress(100);
        const created = await api<ApiSuccess<ProcessingJobResponse>>("/guest/recipes", {
          method: "POST",
          body: JSON.stringify({ filename: file.name, ...(contributor && contributor !== "internet" ? { contributorId: contributor } : {}), ...(contributor === "internet" ? { sourceKind: "internet" } : {}), labels }),
        });
        setJob(created.data);
        setStage("done");
        return;
      }
      let id = assetId;
      if (!id) {
        setStage("uploading"); setUploadProgress(0);
        const result = await api<ApiSuccess<UploadIntentResponse>>("/media/upload-intents", { method: "POST", body: JSON.stringify({ filename: file.name, contentType: file.type, byteSize: file.size }) });
        await uploadToS3(result.data, file, setUploadProgress);
        id = result.data.assetId; setAssetId(id);
      }
      setStage("confirming");
      await api<void>(`/media/${id}/complete`, { method: "POST" });
      setStage("creating_job");
      const created = await api<ApiSuccess<ProcessingJobResponse>>(`/media/${id}/jobs`, { method: "POST", body: JSON.stringify({ ...(contributor === "internet" ? { sourceKind: "internet" } : contributor ? { contributorId: contributor } : {}), labels }) });
      setJob(created.data); setStage("processing");
    } catch (cause) { setStage("idle"); setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again."); }
  }
  const acceptFile = (next?: File) => {
    if (!next) return;
    if (busy || job) return;
    if (!next.type.startsWith("video/")) {
      setFile(undefined); setAssetId(undefined);
      return setError("Choose a video file (MP4, MOV, or WEBM).");
    }
    if (next.size === 0 || next.size > maximumBytes) {
      setFile(undefined); setAssetId(undefined);
      return setError(next.size === 0 ? "Choose a video file that is not empty." : "This video exceeds the 2 GB upload limit.");
    }
    setError("");
    setAssetId(undefined);
    setFile(next);
  };
  const onChange = (event: ChangeEvent<HTMLInputElement>) =>
    acceptFile(event.target.files?.[0]);
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    acceptFile(event.dataTransfer.files?.[0]);
  };
  return (
    <section className={styles.page}>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>PRIVATE FAMILY ARCHIVE</p>
          <h1>Preserve a Recipe</h1>
          <p>Turn a cooking video into a clear, step-by-step family recipe.</p>
        </div>
        <img src="/images/demo/kitchen-still-life.png" alt="Decorative brass kitchen vessels" />
      </header>
      <ol className={styles.stepper} aria-label="Preservation progress">
        <li className={styles.active}>
          <span>1</span>
          <b>Upload Video</b>
        </li>
        <li>
          <span>2</span>Recipe Details
        </li>
        <li>
          <span>3</span>AI Processing
        </li>
        <li>
          <span>4</span>Review &amp; Save
        </li>
      </ol>
      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          <div
            className={styles.dropzone}
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDrop}
          >
            <div className={styles.uploadIcon}>
              <Icon name="upload" />
            </div>
            <h2>{file ? "Your video is ready" : "Upload a Cooking Video"}</h2>
            {file ? (
              <div className={styles.file}>
                <Icon name="video" />
                <div>
                  <strong>{file.name}</strong>
                  <small>
                    {(file.size / 1_000_000).toFixed(1)} MB · {contributor === "internet" ? "Internet" : contributors.find((item) => item.id === contributor)?.displayName ?? "Source not specified"}
                  </small>
                </div>
                <button
                  disabled={busy || !!job}
                  onClick={() => { setFile(undefined); setAssetId(undefined); if (input.current) input.current.value = ""; }}
                  aria-label="Remove selected video"
                >
                  <Icon name="close" />
                </button>
              </div>
            ) : (
              <p>Drag and drop a video here, or click to browse</p>
            )}
            <input
              ref={input}
              className={styles.hidden}
              type="file"
              accept="video/*"
              disabled={busy || !!job}
              onChange={onChange}
            />
            <button
              className={styles.choose}
              type="button"
              disabled={busy || !!job}
              onClick={() => input.current?.click()}
            >
              <Icon name="folder" />
              {file ? "Choose Another Video" : "Choose Video"}
            </button>
            {file && !job && <button className={styles.start} type="button" disabled={busy} onClick={() => void start()}>{busy ? "Please wait…" : assetId ? "Retry processing" : "Upload and prepare recipe"}</button>}
            {(busy || job) && <div className={styles.progress} role="status" aria-live="polite">
              {stage === "uploading" ? <><strong>Uploading privately · {uploadProgress}%</strong><progress max={100} value={uploadProgress} /></> : stage === "confirming" ? "Confirming upload…" : stage === "creating_job" ? "Creating processing job…" : job && <><strong>{job.status === "candidate_ready" ? "Candidate ready for review" : job.status === "failed" ? "Processing failed" : `Processing: ${job.status.replaceAll("_", " ")}`}</strong><progress max={100} value={job.progressPercent}/><span>{job.progressPercent}%</span>{job.failureMessage && <p>{job.failureMessage}</p>}{job.recipeCandidateId && <Link className={styles.start} href={`/recipes/${job.recipeCandidateId}`}>Review candidate</Link>}</>}
            </div>}
            {job?.status === "failed" && <button className={styles.start} type="button" onClick={() => { setJob(undefined); setStage("idle"); setError(""); }}>Try processing again</button>}
            <small className={styles.supported}>
              Supported: MP4, MOV, WEBM <i /> Up to 2 GB
            </small>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </div>
          <section className={styles.tips}>
            <h2>
              <Icon name="sparkles" /> Tips for Better Results
            </h2>
            <div className={styles.tipGrid}>
              {[
                [
                  "video",
                  "Record clearly",
                  "Keep the cooking area and hands visible.",
                ],
                [
                  "users",
                  "Keep the audio natural",
                  "Family explanations help preserve their words.",
                ],
                [
                  "clock",
                  "Cover the full process",
                  "Show key ingredients and the final dish.",
                ],
                [
                  "sparkles",
                  "Mention key cues",
                  "Texture, colour, and consistency matter.",
                ],
              ].map(([icon, title, copy]) => (
                <article key={title}>
                  <Icon name={icon as "video"} />
                  <b>{title}</b>
                  <p>{copy}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
        <aside className={styles.sideColumn}>
          <section className={styles.how}>
            <h2>
              <Icon name="sparkles" /> How It Works
            </h2>
            <ol>
              {[
                [
                  "video",
                  "1. Upload your video",
                  "Share a private family cooking recording.",
                ],
                [
                  "chef",
                  "2. We prepare a candidate",
                  "Speech and observations remain attributable.",
                ],
                [
                  "edit",
                  "3. Review and edit",
                  "Nothing is approved automatically.",
                ],
                [
                  "book",
                  "4. Save when ready",
                  "You decide what belongs in the cookbook.",
                ],
              ].map(([icon, title, copy]) => (
                <li key={title}>
                  <span>
                    <Icon name={icon as "video"} />
                  </span>
                  <div>
                    <b>{title}</b>
                    <p>{copy}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className={styles.contributor}>
            <RecipeLabels value={labels} onChange={setLabels} disabled={busy || !!job} />
            <p className={styles.eyebrow}>RECIPE CONTRIBUTOR</p>
            <h2>Who is cooking? (optional)</h2>
            <label htmlFor="contributor">
              Keep every family version distinct.
            </label>
            <select
              id="contributor"
              value={contributor}
              disabled={busy || !!job || loadingContributors}
              onChange={(event) => setContributor(event.target.value)}
            >
              <option value="">{loadingContributors ? "Loading contributors…" : "Source not specified"}</option>
              <option value="internet">Internet recipe</option>
              {contributors.map((person) => (
                <option key={person.id} value={person.id}>{person.displayName}</option>
              ))}
            </select>
            {showCreate ? (
              <div className={styles.create}>
                <input
                  aria-label="New contributor name"
                  value={newName}
                  maxLength={160}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Family member's name"
                />
                <button
                  disabled={creating || busy || !!job}
                  onClick={() => void addContributor()}
                >
                  {creating ? "Adding…" : "Add"}
                </button>
              </div>
            ) : (
              <button
                className={styles.addPerson}
                disabled={busy || !!job}
                onClick={() => setShowCreate(true)}
              >
                <Icon name="plus" /> Add a family contributor
              </button>
            )}
          </section>
          <section className={styles.privacy}>
            <Icon name="leaf" />
            <div>
              <b>Your original video stays private</b>
              <p>
                Short, silent video clips may be analyzed to identify quantities.
                These clips may show people and surroundings.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
