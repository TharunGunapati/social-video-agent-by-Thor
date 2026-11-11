"""
Ask an AI model for text. Claude first, Gemini as a fallback.

Claude:  ANTHROPIC_API_KEY, optional CLAUDE_MODEL (default below)
Gemini:  GEMINI_API_KEY, optional GEMINI_MODEL

Returns (text, model_name). Raises if no provider is configured or all fail.
"""

import os
import time

CLAUDE_MODEL = os.getenv("CLAUDE_MODEL") or "claude-sonnet-5-5"
GEMINI_MODEL = os.getenv("GEMINI_MODEL") or "gemini-3.5-flash"

SYSTEM = (
    "You write short, honest social media video scripts for ReStructure AI. "
    "You never invent facts, numbers, quotes, or product claims that are not in the brief."
)


def ask_claude(prompt):
    import anthropic

    client = anthropic.Anthropic(max_retries=3, timeout=90)
    message = client.messages.create(
        model=CLAUDE_MODEL,
        max_tokens=1200,
        system=SYSTEM,
        messages=[{"role": "user", "content": prompt}],
    )
    text = "".join(block.text for block in message.content if block.type == "text")
    if not text.strip():
        raise RuntimeError("Claude returned an empty reply")
    return text, CLAUDE_MODEL


def ask_gemini(prompt):
    from google import genai
    from google.genai.errors import ClientError, ServerError

    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    last_error = None
    # If a model name is retired, move on to the next one instead of failing.
    models = [GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-2.5-flash"]
    for model in dict.fromkeys(models):
        for attempt in range(1, 4):
            try:
                print(f"Asking {model} (try {attempt})...")
                response = client.models.generate_content(
                    model=model, contents=f"{SYSTEM}\n\n{prompt}"
                )
                return response.text or "", model
            except (ServerError, ClientError) as error:
                last_error = error
                text = str(error).lower()
                if "404" in text or "not_found" in text or "not found" in text:
                    print(f"{model} is not available; trying the next model.")
                    break
                busy = any(code in text for code in ("429", "503", "unavailable", "high demand"))
                if not busy:
                    raise
                wait = 20 * attempt
                print(f"Gemini is busy. Waiting {wait} seconds.")
                time.sleep(wait)
    raise last_error


def ask(prompt):
    errors = []
    if os.getenv("ANTHROPIC_API_KEY"):
        try:
            print(f"Asking Claude ({CLAUDE_MODEL})...")
            return ask_claude(prompt)
        except Exception as error:
            print(f"Claude failed: {error}")
            errors.append(f"Claude: {error}")
    if os.getenv("GEMINI_API_KEY"):
        try:
            return ask_gemini(prompt)
        except Exception as error:
            print(f"Gemini failed: {error}")
            errors.append(f"Gemini: {error}")
    if not errors:
        raise RuntimeError("No AI provider configured. Set ANTHROPIC_API_KEY or GEMINI_API_KEY.")
    raise RuntimeError("; ".join(errors))
