"""Prepares src/projects/rag/data.json and tests/rag.fixtures.json from music-rag-assistant.

Run it with the packages of that project and pymupdf, after its database has been built:

    EMBEDDING_MODEL=huggingface python tools/rag_data.py PATH/music-rag-assistant

Searching uses the project's own retriever. Answers and judge scores come from its saved
evaluation/answer_results.json, so nothing is sent to OpenAI.
"""
import base64
import json
import os
import re
import struct
import sys
import unicodedata
from pathlib import Path

import numpy as np
import pymupdf
import pypdf

CANDIDATES = 30
PAPERS = ("Symbotunes.pdf", "SONICS.pdf")
SITE = Path(__file__).resolve().parents[1]
SCALE = 1000


def pack(kind: str, values: list[int]) -> str:
    return base64.b64encode(struct.pack(f"<{len(values)}{kind}", *values)).decode()


def letters(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", text).lower() if c.isalnum())


class Page:
    """Letters of a PDF page with their places, to find where a chunk was printed."""

    def __init__(self, page: pymupdf.Page) -> None:
        self.width, self.height = page.rect.width, page.rect.height
        self.text, self.cursor = "", 0
        self.places: list[tuple[int, float, float]] = []
        self.lines: list[tuple[float, ...]] = []
        self.pictures = [self.scaled(*b["bbox"]) for b in page.get_text("dict")["blocks"] if b["type"] == 1]
        for block in page.get_text("rawdict")["blocks"]:
            for line in block.get("lines", []):
                self.lines.append(line["bbox"])
                for char in (c for span in line["spans"] for c in span["chars"]):
                    for letter in letters(char["c"]):
                        self.text += letter
                        self.places.append((len(self.lines) - 1, char["bbox"][0], char["bbox"][2]))

    def scaled(self, x0: float, y0: float, x1: float, y1: float) -> list[int]:
        box = (x0 / self.width, y0 / self.height, (x1 - x0) / self.width, (y1 - y0) / self.height)
        return [min(SCALE, max(0, round(SCALE * v))) for v in box]

    def find(self, chunk: str) -> list[list[int]]:
        """Boxes of the printed lines, in thousandths of the page."""
        boxes: list[list[int]] = []
        for line in filter(None, map(letters, chunk.split("\n"))):
            start = self.text.find(line, max(0, self.cursor - 120))
            if start < 0:
                start = self.text.find(line)
            if start < 0 or len(line) < 3:
                continue
            self.cursor = start + len(line)
            spans: dict[int, list[float]] = {}
            for number, left, right in self.places[start:self.cursor]:
                span = spans.setdefault(number, [left, right])
                span[0], span[1] = min(span[0], left), max(span[1], right)
            for number, (left, right) in spans.items():
                _, top, _, bottom = self.lines[number]
                if bottom - top > 40:  # the vertical arXiv stamp
                    continue
                box = self.scaled(left, top, right, bottom)
                same = next((b for b in boxes if abs(b[1] - box[1]) < 4 and abs(box[0] - b[0] - b[2]) < 30), None)
                if same:
                    same[2], same[3] = box[0] + box[2] - same[0], max(same[3], box[3])
                else:
                    boxes.append(box)
        return boxes


def main(project: Path) -> None:
    os.chdir(project)
    sys.path[:0] = [str(project / "app"), str(project / "evaluation")]
    from eval_dataset import EVAL_DATASET
    from langchain_text_splitters import RecursiveCharacterTextSplitter
    from retriever import get_embeddings, get_retriever, get_vectorstore, source_metadata_filter

    stored = get_vectorstore().get(include=["documents", "metadatas", "embeddings"])
    texts, sources = stored["documents"], [(m["source"], m["page"]) for m in stored["metadatas"]]
    vectors = np.array(stored["embeddings"])
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
    number = {text: i for i, text in enumerate(texts)}

    def search(query: str, paper: str | None = None) -> list[int]:
        retriever = get_retriever(source_metadata_filter(paper) if paper else None)
        return [number[doc.page_content] for doc in retriever.invoke(query)]

    pages: dict[tuple[str, int], Page] = {}
    for paper in PAPERS:
        for i, page in enumerate(pymupdf.open(f"data/documents/{paper}")):
            pages[paper, i] = Page(page)
    order = list(pages)
    boxes = [pages[source].find(text) for text, source in zip(texts, sources)]

    answers = json.loads(Path("evaluation/answer_results.json").read_text(encoding="utf-8"))["details"]
    questions, shown = [], set()
    for entry, answer in zip(EVAL_DATASET, answers):
        scores = vectors @ np.array(get_embeddings().embed_query(entry["question"]))
        candidates = [int(i) for i in np.argsort(-scores)[:CANDIDATES]]
        shown.update(candidates)
        alike = vectors[candidates] @ vectors[candidates].T
        questions.append({
            "keywords": entry["expected_keywords"],
            "answer": answer["answer_preview"],
            "judge": answer["llm_judge_score"],
            "scores": pack("h", [round(SCALE * float(s)) for s in scores]),
            "candidates": candidates,
            "alike": pack("h", [round(SCALE * float(alike[i, j])) for i in range(CANDIDATES) for j in range(i)]),
            "picks": search(entry["question"]),
        })

    compared: dict[str, list[int]] = {}
    for i in search("Compare the datasets described in both papers"):
        compared.setdefault(sources[i][0], []).append(i)

    sample = pypdf.PdfReader("data/documents/Symbotunes.pdf").pages[1].extract_text()
    sample = sample[:sample.index("3. USAGE")].strip()
    email = re.compile(r"\{?[\w., ]*\}?@[\w.]+")
    data = {
        "pageOf": [order.index(source) for source in sources],
        "boxCounts": [len(b) for b in boxes],
        "boxes": pack("H", [v for chunk in boxes for box in chunk for v in box]),
        "pictures": [page.pictures for page in pages.values()],
        "texts": {i: email.sub("[e-mail]", texts[i]) for i in sorted(shown)},
        "questions": questions,
        "tools": {
            "compare": [i for found in compared.values() for i in found[:2]],
            "summarize": search("summary overview introduction conclusion", "Symbotunes.pdf"),
        },
        "sample": sample,
    }
    write = lambda path, value: (SITE / path).write_text(
        json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    write("src/projects/rag/data.json", data)
    write("tests/rag.fixtures.json", [
        {"size": size, "overlap": overlap, "chunks": RecursiveCharacterTextSplitter(
            chunk_size=size, chunk_overlap=overlap, separators=["\n\n", "\n", ".", " "]).split_text(sample)}
        for size in (200, 350, 500, 1000) for overlap in (0, 50, 180)
    ])


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
