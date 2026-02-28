import os
import asyncio
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File
from typing import List
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai
from google.genai import types

load_dotenv()

app = FastAPI(title="Legacy Archaeologist Mapper")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


API_KEY = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=API_KEY)

# Define the "Archaeologist" Persona
SYSTEM_INSTRUCTION = (
    "You are a Legacy Systems Archaeologist. Your task is to extract pure business logic, "
    "ignoring syntax-specific boilerplate. Output logic maps in Mermaid.js format."
)

CHAT_CONFIG = types.GenerateContentConfig(
    system_instruction=SYSTEM_INSTRUCTION
)

# Define the "Architect" Persona
ARCHITECT_INSTRUCTION = (
    "You are a Modern Systems Architect. Your task is to take a 'Logic Manifest' "
    "and a 'Mermaid Map' and reconstruct them into a clean, modern FastAPI application. "
    "Always use Pydantic models, type hints, and Dependency Injection."
)

ARCHITECT_CONFIG = types.GenerateContentConfig(
    system_instruction=ARCHITECT_INSTRUCTION
)

class FileMappingResponse(BaseModel):
    filename: str
    logic_manifest: str
    mermaid_code: str

class MappingResponse(BaseModel):
    results: List[FileMappingResponse]

class ReconstructRequest(BaseModel):
    manifest: str
    mermaid_code: str

class ReconstructResponse(BaseModel):
    scaffold: str
    logic: str
    tests: str

async def _process_single_file(filename: str, legacy_code: str) -> dict:
    """Process one file: manifest then mermaid (sequential within file, parallel across files)."""
    manifest_prompt = (
        f"Analyze this legacy code from file '{filename}':\n\n{legacy_code}\n\n"
        "Break this code into a JSON list of functions. For each, identify: "
        "1. Inputs, 2. Logic/Rules, 3. Side Effects, 4. Output."
    )
    map_prompt = (
        "Using that manifest, create a Mermaid.js flowchart. Use 'subgraph' to group "
        "related modules. Focus on how data flows from entry point to output.\n\n"
        "Return ONLY the raw Mermaid diagram syntax starting with 'graph' or 'flowchart'. "
        "No markdown code fences, no explanation, no extra text — just the diagram."
    )

    # Chat messages must be sequential within the same session
    chat = await asyncio.to_thread(
        client.chats.create, model="gemini-3-flash-preview", config=CHAT_CONFIG
    )
    manifest_res = await asyncio.to_thread(chat.send_message, manifest_prompt)
    mermaid_res = await asyncio.to_thread(chat.send_message, map_prompt)

    return {
        "filename": filename,
        "logic_manifest": manifest_res.text,
        "mermaid_code": mermaid_res.text,
    }


@app.post("/map-legacy-code", response_model=MappingResponse)
async def map_code(files: List[UploadFile] = File(...)):
    # Read all file contents concurrently, then process all files in parallel
    file_contents = await asyncio.gather(*[f.read() for f in files])

    tasks = [
        _process_single_file(file.filename, content.decode("utf-8"))
        for file, content in zip(files, file_contents)
    ]
    results = await asyncio.gather(*tasks)

    return {"results": list(results)}


@app.post("/reconstruct-code", response_model=ReconstructResponse)
async def reconstruct_code(body: ReconstructRequest):
    # All three steps only require the original manifest + mermaid — run in parallel
    context = (
        f"Logic Manifest:\n\n{body.manifest}\n\n"
        f"Mermaid Map:\n\n{body.mermaid_code}\n\n"
    )

    scaffold_prompt = (
        context +
        "Create a complete FastAPI project structure. Generate Pydantic models "
        "for all inputs and outputs identified."
    )
    port_prompt = (
        context +
        "Rewrite each function identified in the manifest into modern FastAPI "
        "endpoint logic. Ensure side effects like database writes are handled via "
        "Dependency Injection placeholders."
    )
    test_prompt = (
        context +
        "Based on the original legacy rules, write 3 pytest cases that prove "
        "this new implementation is identical in behavior to the old system."
    )

    def _send(prompt: str, config: types.GenerateContentConfig) -> str:
        chat = client.chats.create(model="gemini-3-flash-preview", config=config)
        return chat.send_message(prompt).text

    scaffold_res, port_res, test_res = await asyncio.gather(
        asyncio.to_thread(_send, scaffold_prompt, ARCHITECT_CONFIG),
        asyncio.to_thread(_send, port_prompt, ARCHITECT_CONFIG),
        asyncio.to_thread(_send, test_prompt, ARCHITECT_CONFIG),
    )

    return {
        "scaffold": scaffold_res,
        "logic": port_res,
        "tests": test_res,
    }

