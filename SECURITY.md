# Security Policy

## Reporting a Vulnerability

If you believe you've found a security issue in Voice Prompt, please report it privately.

**Contact**: Open a private security advisory on [GitHub](https://github.com/efeecllk/voice-prompt/security/advisories/new)

When reporting, please include:
- Steps to reproduce the issue
- Impact assessment
- Minimal proof-of-concept (if available)

We take all security reports seriously and will respond promptly.

## Security Considerations


### Data Privacy

- With the on-device engine, voice never leaves the computer, and text only does if you pick a prompt template or describe a new one out loud
- With the cloud engine, recordings go to the speech service you chose, and text to the text service you chose
- API keys are stored unencrypted in the app's settings file, and each is only sent to its own service
- History and favorites are stored locally on your device

### Network Security

- All API communications use HTTPS/TLS encryption
- The app connects to the services you chose (`api.openai.com`, `api.groq.com`, `api.anthropic.com` or `generativelanguage.googleapis.com`), to GitHub to check for updates, and to Hugging Face to download a TinyASR model when you ask for one

## Responsible Disclosure

We kindly ask that you:
- Give us reasonable time to address the issue before public disclosure
- Avoid accessing or modifying other users' data
- Act in good faith to avoid privacy violations

Thank you for helping keep Voice Prompt secure!
