# Internal media worker

## Recipe assistant text provider

The recipe question-answering assistant uses `ASSISTANT_PROVIDER` from
`apps/ai-service/.env`. It is set to `groq` here with `GROQ_MODEL_ID` defaulting
to `openai/gpt-oss-20b`; paste the API key into `GROQ_API_KEY`. Set
`ASSISTANT_PROVIDER=gemini` to use the existing Gemini integration instead.
This provider handles text planning and answer synthesis only. Video checks
continue to use the configured Twelve Labs integration.

## Standalone Pegasus quantity analysis

`pegasus_quantity.py` is an experimental Bedrock adapter. It extracts a newly
encoded clip of at most six seconds around the spoken phrase and strips audio.
As requested, the clip is **not face blurred** and may identify people. The
original file is not sent. Results separate speech, written labels, and visual
estimates; model confidence is not independent verification.

Once Pegasus access is available, run from the repository root:

```powershell
apps/ai-service/.venv/Scripts/python.exe apps/ai-service/pegasus_quantity.py 'C:\Users\ankit\Downloads\food_sample_video.mp4' --start 25.079 --end 25.76 --spoken 'थोड़ा सा नमक' --ingredient 'salt' --output uploads/pegasus-salt-result.json
```

This invokes a third-party AWS Marketplace model and may incur charges. AWS
credentials use the standard chain. `--region` and `--model-id` override the
default US West region and global inference profile. The output must not exist
already. FFmpeg and ffprobe are required; temporary clips are removed after the
request. The adapter and `quantity_orchestrator.py` are kept out of the safe
`development` worker mode, but are wired into the explicitly enabled
`processing` mode. That mode validates the recipe candidate, resolves eligible
ambiguous quantities, and persists the candidate plus evidence atomically.
For direct Twelve Labs access, put the key in `apps/ai-service/.env` as
`TWELVELABS_API_KEY` and set `PEGASUS_PROVIDER=twelvelabs`. This file is
gitignored. Direct quantity analysis uses Pegasus 1.6 by default. Install the requirements again after updating them. The worker loads
the root `.env` and then this file; pre-existing environment variables take
precedence. Bedrock remains available with `PEGASUS_PROVIDER=bedrock`.
For transcript-to-recipe extraction, set `RECIPE_PROVIDER=gemini` and add
`GEMINI_API_KEY` to `apps/ai-service/.env`. `GEMINI_MODEL_ID` defaults to
`gemini-3.5-flash-lite`. Google receives the timestamped transcript, not the
video. Google API billing, data terms and account limits apply. Set
`RECIPE_PROVIDER=bedrock` to use Nova when Bedrock access is restored.
Direct requests send the silent, potentially unblurred clip to Twelve Labs and
are billed by Twelve Labs, not AWS. Test one clip from the repository root:

```powershell
apps/ai-service/.venv/Scripts/python.exe apps/ai-service/twelvelabs_quantity.py 'C:\Users\ankit\Downloads\food_sample_video.mp4' --start 25.079 --end 25.76 --spoken 'थोड़ा सा नमक' --ingredient salt --output uploads/twelvelabs-salt-result.json
```

The worker is an explicitly enabled database poller with a safe
**development** mode and a real **processing** mode.
It claims queued jobs atomically with PostgreSQL `FOR UPDATE SKIP LOCKED`, checks
that the original asset and contributor belong to the job owner, downloads the
original through server-side S3 permissions, and extracts local audio with FFmpeg.
Development mode saves an empty, clearly marked candidate. Processing mode uses
the configured Transcribe, recipe extraction, and Pegasus adapters and persists only
validated, source-linked candidate data. A failed visual quantity analysis is
nonfatal and leaves the original spoken quantity unchanged.

Install dependencies in an isolated Python environment using `pip install -r
requirements.txt`, install FFmpeg on the worker machine, and run `python
worker.py` with `TADKA_WORKER_MODE=development`, `DATABASE_URL`,
`S3_MEDIA_BUCKET`, and optionally `AWS_REGION` set. AWS credentials must use a
server-side role or standard AWS credential chain. No public FastAPI endpoint is
provided. The database connection validates RDS TLS using the checked-in Sydney
CA bundle, and the configured database hostname must match the certificate.

Temporary local media is removed when each job finishes. The original video is
never sent to an AI provider. `face_blur.py` is a local preprocessing adapter,
not a guarantee of anonymity: OpenCV's frontal-face detector can miss faces,
especially profiles and occluded faces. It is **not wired to an external model**.
Before enabling visual analysis, implement a fail-closed frame sampling path,
confirm its privacy policy and test its recall on representative videos.

`Transcriber`, recipe extraction, and quantity analysis are adapter boundaries.
A visual adapter failure is nonfatal and leaves quantities undetermined. Model
access, AWS Transcribe staging, Bedrock region/permissions, and a production
worker lease/heartbeat remain to be configured explicitly. Do not use the
development worker in production.

An interrupted worker leaves an in-flight job in its last state. There is no
claim lease or heartbeat in the existing schema: do not automatically requeue
these jobs until a safe recovery mechanism is designed. A separate maintenance
operation should determine whether a worker is still active before recovery.

Run tests from this directory with `python -m unittest -v test_worker.py`.

## Standalone Hinglish transcription test

`transcribe_sample.py` is a separate experiment, not integrated into the worker.
It extracts mono audio with FFmpeg, temporarily uploads it to a private S3 bucket,
and starts an Amazon Transcribe batch job with `hi-IN` and `en-IN` multilingual
identification. The original video is not uploaded. The AWS JSON, including raw
transcript and word timestamps, is saved locally without overwriting an existing
file. No transcript is written to the recipe database.

From the repository root, with AWS credentials already configured using the
standard AWS credential chain and a private Sydney bucket named in `S3_MEDIA_BUCKET`:

```powershell
apps/ai-service/.venv/Scripts/python.exe apps/ai-service/transcribe_sample.py 'C:\Users\ankit\Downloads\food_sample_video.mp4'
```

The output defaults to `uploads/transcription-test.json` (gitignored). Supply
`--bucket`, `--region`, or `--output` to override these settings. The bucket must
be private, in the same region as Transcribe, and the configured identity must have
appropriate S3 and Transcribe permissions. Temporary audio and AWS transcript
objects use a random `transcription-tests/` prefix. They are deleted after a
known terminal result and successful local save, except the audio is also removed
after a known failure. If job submission or polling fails or times out, the input
is retained so an in-flight job does not lose its source; inspect the AWS console
and clean up the specific test objects when no longer needed. Bucket versioning
may retain old versions even after deletion. Transcribe job records remain in AWS.
AWS may retain content according to its service policy. No automatic bulk deletion
or bucket-policy changes are performed.

Test locally with `python -m unittest -v test_transcribe_sample.py test_worker.py`.

## Standalone transcript-to-recipe experiment

`recipe_sample.py` sends a local Transcribe transcript to Sydney Nova Pro and
stores an experimental JSON candidate under `uploads/`; it does not update the
worker or database. It verifies that cited word IDs exist, but this does not prove
that the words support a claim, that a quantity is exact, or that speech timestamps
mark actual cooking actions. The first sample returned sparse evidence references,
omitted frying oil from the ingredient list, and classified a water temperature as
a quantity. It must not be used as an approved recipe or production pipeline.
