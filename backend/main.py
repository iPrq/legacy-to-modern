import os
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

@app.post("/map-legacy-code", response_model=MappingResponse)
async def map_code(files: List[UploadFile] = File(...)):
    results = []

    for file in files:
        content = await file.read()
        legacy_code = content.decode("utf-8")

        # Step 1: Generate the "Logic Manifest" for this file
        manifest_prompt = (
            f"Analyze this legacy code from file '{file.filename}':\n\n{legacy_code}\n\n"
            "Break this code into a JSON list of functions. For each, identify: "
            "1. Inputs, 2. Logic/Rules, 3. Side Effects, 4. Output."
        )

        chat = client.chats.create(model="gemini-3-flash-preview", config=CHAT_CONFIG)
        manifest_res = chat.send_message(manifest_prompt)

        # Step 2: Generate the Mermaid Map based on that manifest
        map_prompt = (
            "Using that manifest, create a Mermaid.js flowchart. Use 'subgraph' to group "
            "related modules. Focus on how data flows from entry point to output.\n\n"
            "Return ONLY the raw Mermaid diagram syntax starting with 'graph' or 'flowchart'. "
            "No markdown code fences, no explanation, no extra text — just the diagram."
        )
        mermaid_res = chat.send_message(map_prompt)

        results.append({
            "filename": file.filename,
            "logic_manifest": manifest_res.text,
            "mermaid_code": mermaid_res.text,
        })

    return {"results": results}


@app.post("/reconstruct-code", response_model=ReconstructResponse)
async def reconstruct_code(body: ReconstructRequest):
    chat = client.chats.create(model="gemini-3-flash-preview", config=ARCHITECT_CONFIG)

    # Step 1: Scaffold the FastAPI App
    scaffold_prompt = (
        f"Using this Logic Manifest:\n\n{body.manifest}\n\n"
        f"And this Mermaid Map:\n\n{body.mermaid_code}\n\n"
        "Create a complete FastAPI project structure. Generate Pydantic models "
        "for all inputs and outputs identified."
    )
    scaffold_res = chat.send_message(scaffold_prompt)

    # Step 2: Port the logic function-by-function
    port_prompt = (
        "Now rewrite each function identified in the manifest into modern FastAPI "
        "endpoint logic. Ensure side effects like database writes are handled via "
        "Dependency Injection placeholders."
    )
    port_res = chat.send_message(port_prompt)

    # Step 3: Generate pytest validation cases
    test_prompt = (
        "Based on the original legacy rules, write 3 pytest cases that prove "
        "this new implementation is identical in behavior to the old system."
    )
    test_res = chat.send_message(test_prompt)

    return {
        "scaffold": scaffold_res.text,
        "logic": port_res.text,
        "tests": test_res.text,
    }

