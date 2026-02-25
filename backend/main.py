import os
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File
from pydantic import BaseModel
from google import genai
from google.genai import types

load_dotenv()

app = FastAPI(title="Legacy Archaeologist Mapper")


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

class MappingResponse(BaseModel):
    logic_manifest: str
    mermaid_code: str

@app.post("/map-legacy-code", response_model=MappingResponse)
async def map_code(file: UploadFile = File(...)):
    # Read the legacy file content [cite: 9]
    content = await file.read()
    legacy_code = content.decode("utf-8")

    # Step 1: Generate the "Logic Manifest" (JSON-like structure) [cite: 11, 12]
    manifest_prompt = (
        f"Analyze this legacy code:\n\n{legacy_code}\n\n"
        "Break this code into a JSON list of functions. For each, identify: "
        "1. Inputs, 2. Logic/Rules, 3. Side Effects, 4. Output."
    )
    
    chat = client.chats.create(model="gemini-3-flash-preview", config=CHAT_CONFIG)
    manifest_res = chat.send_message(manifest_prompt)

    # Step 2: Generate the Mermaid Map based on that manifest
    map_prompt = (
        "Using that manifest, create a Mermaid.js flowchart. Use 'subgraph' to group "
        "related modules. Focus on how data flows from entry point to output."
    )
    mermaid_res = chat.send_message(map_prompt)

    return {
        "logic_manifest": manifest_res.text,
        "mermaid_code": mermaid_res.text
    }

