# Cloud recovery

A cloud service that fails or never answers must not cost the user what they said.

**Get there:** dictate with the cloud engine while the service is down, the key is wrong or the
network stalls. The error on the main screen then has "Try again" next to it.

**Drive:** `openai.failWith` answers with an error. A Playwright route that never answers, with
`page.clock`, stands in for a stalled connection. Journeys: `retry-a-cloud-recording`,
`a-kept-recording-is-only-for-the-cloud`.

**Proof:** "Try again" sends the same recording without opening the microphone again, and the
result is delivered once.

**Watch for**
- A request is given up after a minute, plus time to upload a long recording.
- The recording is kept in memory only. The next dictation, or quitting the app, drops it.
- With the on-device engine chosen there is no "Try again": it would upload the recording.
- When only the translation fails, the words were already heard. They are copied, with no retry.
