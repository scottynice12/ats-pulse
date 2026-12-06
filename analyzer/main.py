"""ATS Pulse analyzer: the Python piece.

The database (supabase/migrations/002_scoring.sql) does the real scoring. This
small service adds a second opinion: it sends the resume, the job and the SQL
result to Gemini and returns short AI notes as JSON.

Run locally:
    pip install -r analyzer/requirements.txt
    set GEMINI_API_KEY and ANALYZER_SECRET in analyzer/.env (see README)
    uvicorn analyzer.main:app --port 8000

Try it without the web app:
    python -m analyzer.main --demo
"""

from __future__ import annotations

import json
import re
import os
import sys

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

try:  # Optional: load analyzer/.env when python-dotenv is installed.
    from dotenv import load_dotenv

    load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
except ImportError:
    pass

MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")


class AnalyzeIn(BaseModel):
    resume: str = Field(min_length=80, max_length=20000)
    job: str = Field(min_length=80, max_length=20000)
    matched: list[str] = []
    missing: list[str] = []


class AnalyzeOut(BaseModel):
    score: int = Field(ge=0, le=100, description="Overall fit, 0-100")
    summary: str = Field(description="Two sentences on how well the resume fits the job")
    suggestions: list[str] = Field(description="Up to 3 concrete edits to the resume")
    model: str = MODEL


def build_prompt(data: AnalyzeIn) -> str:
    return (
        "You are an experienced technical recruiter reviewing a FICTIONAL resume for a demo tool.\n"
        "A keyword scanner already checked skills. Matched: "
        + (", ".join(data.matched) or "none")
        + ". Missing: "
        + (", ".join(data.missing) or "none")
        + ".\nGive your own overall fit score (0-100), a two-sentence summary, and up to 3 specific, "
        "honest suggestions to improve the resume for THIS job. Do not invent experience the resume "
        "doesn't show.\n\nRESUME:\n"
        + data.resume
        + "\n\nJOB DESCRIPTION:\n"
        + data.job
    )


def analyze(data: AnalyzeIn) -> AnalyzeOut:
    from google import genai  # imported here so --help works without the SDK

    key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GEMINI_API")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not set")
    client = genai.Client(api_key=key)
    response = client.models.generate_content(
        model=MODEL,
        contents=build_prompt(data),
        config={
            "response_mime_type": "application/json",
            "response_schema": {
                "type": "object",
                "properties": {
                    "score": {"type": "integer"},
                    "summary": {"type": "string"},
                    "suggestions": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["score", "summary", "suggestions"],
            },
        },
    )
    raw = json.loads(response.text)
    return AnalyzeOut(
        score=max(0, min(100, int(raw["score"]))),
        summary=str(raw["summary"])[:2000],
        suggestions=[str(s) for s in raw.get("suggestions", [])][:3],
    )


app = FastAPI(title="ATS Pulse analyzer")


@app.get("/health")
def health() -> dict:
    return {"ok": True, "model": MODEL, "gemini_key": bool(os.environ.get("GEMINI_API_KEY") or os.environ.get("GEMINI_API"))}


@app.post("/analyze", response_model=AnalyzeOut)
def analyze_route(data: AnalyzeIn, x_analyzer_secret: str = Header(default="")) -> AnalyzeOut:
    # Only the Next.js server knows this secret, so randoms can't spend your Gemini quota.
    expected = os.environ.get("ANALYZER_SECRET", "")
    if not expected or x_analyzer_secret != expected:
        raise HTTPException(status_code=401, detail="bad or missing x-analyzer-secret")
    try:
        return analyze(data)
    except Exception as err:  # Gemini down, bad key, unparseable answer
        raise HTTPException(status_code=502, detail=f"analyzer failed: {err}") from err


# ── Fake resume writer ──────────────────────────────────────────────────────
# The web app picks the invented name and the fake contact details; Gemini only
# writes the experience. scrub_contacts() then forces every email onto
# example.com and every phone onto 555, and the database checks both again.

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"\(?\b\d{3}\)?[ .-]?\d{3}[ .-]\d{4}\b")


class GenerateIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(pattern=r"^[a-z0-9._-]+@example\.(com|org|net)$")
    phone: str = Field(pattern=r"^\(\d{3}\) 555-01\d{2}$")
    city: str = Field(min_length=2, max_length=60)
    role: str = Field(min_length=2, max_length=80)
    level: str = Field(pattern=r"^(student|entry|mid|senior)$")
    skills: list[str] = Field(default=[], max_length=15)
    target_job: str | None = Field(default=None, max_length=20000)
    strength: str = Field(default="mixed", pattern=r"^(strong|mixed|weak)$")


class GenerateOut(BaseModel):
    headline: str
    body: str
    model: str = MODEL


def scrub_contacts(text: str, email: str, phone: str) -> str:
    text = EMAIL_RE.sub(email, text)
    return PHONE_RE.sub(lambda m: m.group(0) if "555" in m.group(0)[3:9] else phone, text)


def generate(data: GenerateIn) -> GenerateOut:
    from google import genai

    key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GEMINI_API")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not set")
    fit = {
        "strong": "a strong match for the target job",
        "mixed": "a partial match: some required skills, clear gaps",
        "weak": "a weak match: mostly unrelated experience",
    }[data.strength]
    prompt = (
        "Write a short FICTIONAL resume for a demo ATS tool. The person does not exist.\n"
        f"Name: {data.name}. Location: {data.city}. Email: {data.email}. Phone: {data.phone}.\n"
        f"Target role: {data.role}. Career level: {data.level}.\n"
        + (f"Skills to include: {', '.join(data.skills)}.\n" if data.skills else "")
        + (f"Make the resume {fit} for this job post:\n{data.target_job}\n" if data.target_job else "")
        + "Rules: use only the name, email and phone given; invent companies with obviously "
        "made-up names; no real employers, schools or people; 120-220 words; plain text with "
        "the first line 'Name · City · email · phone', then a 2-sentence summary, 2-3 experience "
        "entries with one line each, and a final 'Skills:' line."
    )
    # Keep a reference: an inline Client() can be closed before the call ends.
    client = genai.Client(api_key=key)
    response = client.models.generate_content(
        model=MODEL,
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_schema": {
                "type": "object",
                "properties": {"headline": {"type": "string"}, "body": {"type": "string"}},
                "required": ["headline", "body"],
            },
        },
    )
    raw = json.loads(response.text)
    body = scrub_contacts(str(raw["body"]), data.email, data.phone)[:6000]
    return GenerateOut(headline=str(raw["headline"])[:120], body=body)


@app.post("/generate", response_model=GenerateOut)
def generate_route(data: GenerateIn, x_analyzer_secret: str = Header(default="")) -> GenerateOut:
    expected = os.environ.get("ANALYZER_SECRET", "")
    if not expected or x_analyzer_secret != expected:
        raise HTTPException(status_code=401, detail="bad or missing x-analyzer-secret")
    try:
        return generate(data)
    except Exception as err:
        raise HTTPException(status_code=502, detail=f"generator failed: {err}") from err


if __name__ == "__main__" and "--demo" in sys.argv:
    demo = AnalyzeIn(
        resume=(
            "Jordan Vale · jordan.vale@example.com · (602) 555-0142. Computer science junior. "
            "Built a resume scoring bot in Python that calls the Gemini API with structured prompts. "
            "Comfortable with Git, basic SQL and REST APIs."
        ),
        job=(
            "Junior AI Integration Engineer at Mesa Lantern Labs (fictional). Required: Python, SQL, "
            "LLMs through the Gemini or OpenAI API, prompt engineering, data pipelines, REST APIs. "
            "Nice to have: FastAPI, Docker, CI/CD."
        ),
        matched=["Python", "SQL", "Gemini", "REST APIs", "Git"],
        missing=["LLMs", "Data pipelines", "FastAPI", "Docker", "CI/CD"],
    )
    print(analyze(demo).model_dump_json(indent=2))
