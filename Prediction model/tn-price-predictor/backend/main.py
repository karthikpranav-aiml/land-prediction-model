"""
main.py
-------
FastAPI backend for THALAIVAR LAND & HOUSE PRICE PREDICTOR - Tamil Nadu.
Serves the frontend static files, GeoJSON map data, district statistics,
price prediction endpoint, and one-click CSV model retraining.
"""

from pathlib import Path
import shutil
import tempfile
from typing import Literal

import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.predict import load_model, predict_price
from backend.train_model import DEFAULT_DATA_PATH, DEFAULT_MODEL_PATH, train_and_save

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
DATA_DIR = BASE_DIR / "data"
GEOJSON_PATH = DATA_DIR / "tamilnadu_districts.geojson"

app = FastAPI(
    title="Thalaivar Land & House Price Predictor",
    description="Predict land, house, and apartment prices across all 38 districts of Tamil Nadu.",
    version="1.0.0",
)

# Allow local development requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictionRequest(BaseModel):
    """Input payload validated by Pydantic before running the ML model."""

    district: str = Field(..., min_length=2, description="Tamil Nadu district name")
    area: str = Field(..., min_length=1, description="Locality / area name")
    property_type: Literal["Land", "House", "Apartment"] = "House"
    land_area_sqft: float = Field(..., gt=100, le=100000, description="Land area in sq ft")
    built_up_sqft: float = Field(0, ge=0, le=50000, description="Built-up area in sq ft")
    bedrooms: int = Field(2, ge=0, le=15)
    bathrooms: int = Field(2, ge=0, le=15)
    age_years: int = Field(5, ge=0, le=100)
    road_width_ft: float = Field(30, ge=5, le=200)
    near_bus_stand_km: float = Field(2.0, ge=0, le=50)
    near_school_km: float = Field(1.5, ge=0, le=50)
    near_hospital_km: float = Field(2.5, ge=0, le=50)


@app.get("/api/health")
def health_check():
    """Simple health check endpoint."""
    return {"status": "ok", "model_loaded": DEFAULT_MODEL_PATH.exists()}


@app.get("/api/locations")
def get_locations():
    """Return all districts and their available areas from the dataset."""
    if not DEFAULT_DATA_PATH.exists():
        raise HTTPException(status_code=404, detail="Dataset CSV not found.")

    df = pd.read_csv(DEFAULT_DATA_PATH, usecols=["district", "area"])
    locations = {}
    for district, group in df.groupby("district"):
        locations[str(district)] = sorted(group["area"].dropna().unique().tolist())
    return {"locations": dict(sorted(locations.items()))}


@app.get("/api/district-stats")
def get_district_stats():
    """
    Compute average price per sq ft for every district.
    Used by the Chart.js comparison chart and interactive map tooltips.
    """
    if not DEFAULT_DATA_PATH.exists():
        raise HTTPException(status_code=404, detail="Dataset CSV not found.")

    df = pd.read_csv(DEFAULT_DATA_PATH)
    # Use built_up_sqft for Apartments, land_area_sqft for Land/House
    area_basis = df["land_area_sqft"].where(
        df["property_type"] != "Apartment", df["built_up_sqft"]
    )
    df["price_per_sqft"] = df["price_inr"] / area_basis.clip(lower=1)

    stats = (
        df.groupby("district")
        .agg(
            avg_price_per_sqft=("price_per_sqft", "mean"),
            avg_price_inr=("price_inr", "mean"),
            listings=("price_inr", "count"),
        )
        .reset_index()
        .sort_values("avg_price_per_sqft", ascending=False)
    )

    records = [
        {
            "district": row["district"],
            "avg_price_per_sqft": int(round(row["avg_price_per_sqft"])),
            "avg_price_lakhs": round(row["avg_price_inr"] / 100_000, 2),
            "listings": int(row["listings"]),
        }
        for _, row in stats.iterrows()
    ]
    return {"stats": records}


@app.get("/api/geojson")
def get_geojson():
    """Serve the 38-district Tamil Nadu GeoJSON file."""
    if not GEOJSON_PATH.exists():
        raise HTTPException(status_code=404, detail="Tamil Nadu GeoJSON file not found.")
    return FileResponse(GEOJSON_PATH, media_type="application/geo+json")


@app.post("/api/predict")
def predict(req: PredictionRequest):
    """Predict property price and return estimate, +/-10% range, and price/sq ft."""
    if req.property_type in ("House", "Apartment") and req.built_up_sqft <= 0:
        raise HTTPException(
            status_code=400,
            detail="Please enter a built-up area greater than 0 sq ft for a House or Apartment.",
        )

    try:
        result = predict_price(req.model_dump())
        return result
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}")


@app.post("/api/retrain")
async def retrain_model(file: UploadFile = File(...)):
    """
    Accept a new CSV upload, validate & train a fresh model,
    save model.pkl, and reload it in memory.
    """
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
            shutil.copyfileobj(file.file, tmp)
            tmp_path = Path(tmp.name)

        # Train and validate on the uploaded CSV before replacing the active dataset
        metrics = train_and_save(csv_path=tmp_path, model_path=DEFAULT_MODEL_PATH)
        shutil.copyfile(tmp_path, DEFAULT_DATA_PATH)

        # Reload the cached model so subsequent predictions use the new model immediately
        load_model(force_reload=True)
        return {
            "message": "Model retrained successfully!",
            "metrics": metrics,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Retraining failed: {exc}")
    finally:
        if tmp_path and tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


# Mount frontend static assets and serve index.html at "/"
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/")
def serve_home():
    """Serve the main single-page web application."""
    return FileResponse(FRONTEND_DIR / "index.html")
