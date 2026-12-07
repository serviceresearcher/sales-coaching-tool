# AI Sales Coaching Tool for Qualtrics

This repository contains the code of the AI coaching tool used in Study 3. In each training session, a large language model plays a business buyer in a written cold call. When the call ends, the same model scores the call on a seven-category sales rubric and writes coaching feedback. Participants then make a second call with a different buyer.

## Files

| File | Purpose |
|---|---|
| `baseline.js` | Baseline condition. Score and written feedback after the first call. |
| `outcome_control.js` | Outcome control condition. After the first call, participants can appeal one category score before the written feedback. |
| `process_control.js` | Process control condition. After the first call, participants choose the rubric category the written feedback focuses on. |
| `cloudflare_worker.js` | A small proxy that holds the API key and sends requests to the model. |

## How it works

Each condition is a separate Qualtrics survey. Each training session is one Text/Graphic question that runs the condition's script. The script shows the chat window, counts the turns (seven per call), and saves scores, transcripts and other fields as embedded data.

The script does not hold the API key. It sends every message to the Cloudflare Worker. The Worker checks that the request comes from the survey and carries the study code, adds the key, sets the model and the maximum reply length, and passes the request to the Anthropic API. The key therefore never appears in the participant's browser.

## Setup

1. Create an Anthropic API account and an API key.
2. Create a Cloudflare Worker, paste `cloudflare_worker.js`, and store the API key as an encrypted secret named `ANTHROPIC_API_KEY`. Set `ALLOWED_ORIGINS` to your Qualtrics domain and choose your own `STUDY_TOKEN`.
3. In each script, set `PROXY_URL` to your Worker address and `STUDY_TOKEN` to the same value as in the Worker.
4. In Qualtrics, add two Text/Graphic questions on separate pages. Paste the script into the JavaScript editor of both and set `RUN: 1` in the first and `RUN: 2` in the second.
5. Declare the embedded data fields written by the script in the Survey Flow, with the `__js_` prefix (see the field list in each script).
6. Test the full survey in preview before collecting data.

## Model

The study used Claude Sonnet 5 (`claude-sonnet-5`) through the Anthropic Messages API, collected in September and October 2026.

## Note on reuse

The code can serve as a starting point for training tools in research and practice. It will not give the same results in every setting. Results depend on the model version, the prompts, the scenario and the rubric. Language models do not give exactly the same answer twice, and providers update or retire models over time. Users should adapt the scenario and the rubric to their own products and customers and compare the scores with ratings from experienced sales managers before relying on them.
