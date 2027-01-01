from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Iterator, Optional

import httpx

from app.core.config import get_settings


@dataclass
class AiCompletionResult:
    configured: bool
    content: str
    provider: str
    model: Optional[str] = None
    usage: Optional[dict[str, Any]] = None
    error: Optional[str] = None


class AiProvider(ABC):
    name: str = "base"

    @abstractmethod
    def is_configured(self) -> bool:
        raise NotImplementedError

    @abstractmethod
    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> AiCompletionResult:
        raise NotImplementedError

    def generate_stream(self, system_prompt: str, messages: list[dict[str, str]]) -> Iterator[str]:
        res = self.generate(system_prompt, messages)
        if res.error:
            raise RuntimeError(res.error)
        yield res.content


class GeminiAiProvider(AiProvider):
    name = "gemini"

    def __init__(self, api_key: str, model: str) -> None:
        self.api_key = api_key.strip()
        self.model = model.strip() or "gemini-3.5-flash-lite"

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> AiCompletionResult:
        if not self.is_configured():
            return AiCompletionResult(
                configured=False,
                content="Ask Dravya AI is not configured. Document verification and comparison remain available.",
                provider=self.name,
            )

        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=self.api_key, http_options=types.HttpOptions(timeout=30000))
            contents = []
            for m in messages:
                role = "model" if m["role"] == "assistant" else "user"
                contents.append(types.Content(role=role, parts=[types.Part.from_text(text=m["content"])]))

            response = client.models.generate_content(
                model=self.model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.2,
                    max_output_tokens=1200,
                ),
            )
            text = (response.text or "").strip()
            if not text: raise ValueError("Empty response")
            usage_meta = {}
            if getattr(response, "usage_metadata", None):
                usage_meta = {
                    "prompt_tokens": getattr(response.usage_metadata, "prompt_token_count", None),
                    "candidates_tokens": getattr(response.usage_metadata, "candidates_token_count", None),
                }
            return AiCompletionResult(
                configured=True,
                content=text or "I could not generate a response from the model.",
                provider=self.name,
                model=self.model,
                usage=usage_meta,
            )
        except Exception as exc:
            return AiCompletionResult(
                configured=True,
                content="",
                provider=self.name,
                model=self.model,
                error="AI provider request failed.",
            )

    def generate_stream(self, system_prompt: str, messages: list[dict[str, str]]) -> Iterator[str]:
        if not self.is_configured():
            yield "Ask Dravya AI is not configured. Document verification and comparison remain available."
            return
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key, http_options=types.HttpOptions(timeout=30000))
        contents = [
            types.Content(
                role="model" if m["role"] == "assistant" else "user",
                parts=[types.Part.from_text(text=m["content"])],
            )
            for m in messages
        ]
        for chunk in client.models.generate_content_stream(
            model=self.model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.2,
                max_output_tokens=1200,
            ),
        ):
            if getattr(chunk, "text", None):
                yield chunk.text


class OpenAiCompatibleProvider(AiProvider):
    name = "openai"

    def __init__(self, api_key: str, model: str, base_url: str) -> None:
        self.api_key = api_key.strip()
        self.model = model.strip() or "gpt-4o-mini"
        self.base_url = base_url.rstrip("/")

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> AiCompletionResult:
        if not self.is_configured():
            return AiCompletionResult(
                configured=False,
                content="Ask Dravya AI is not configured. Document verification and comparison remain available.",
                provider=self.name,
            )

        payload_messages = [{"role": "system", "content": system_prompt}] + [
            {"role": m["role"], "content": m["content"]} for m in messages
        ]
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.post(
                    f"{self.base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    json={"model": self.model, "messages": payload_messages, "temperature": 0.2},
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["choices"][0]["message"]["content"].strip()
                if not text:
                    raise ValueError("Empty response")
                return AiCompletionResult(
                    configured=True,
                    content=text,
                    provider=self.name,
                    model=self.model,
                    usage=data.get("usage"),
                )
        except Exception as exc:
            return AiCompletionResult(
                configured=True,
                content="",
                provider=self.name,
                model=self.model,
                error="AI provider request failed.",
            )

def get_ai_provider() -> AiProvider:
    settings = get_settings()
    provider_name = settings.AI_PROVIDER.strip().lower()
    if provider_name == "openai":
        return OpenAiCompatibleProvider(
            api_key=settings.OPENAI_API_KEY,
            model=settings.OPENAI_MODEL,
            base_url=settings.OPENAI_BASE_URL,
        )
    return GeminiAiProvider(
        api_key=settings.GEMINI_API_KEY,
        model=settings.GEMINI_MODEL,
    )
