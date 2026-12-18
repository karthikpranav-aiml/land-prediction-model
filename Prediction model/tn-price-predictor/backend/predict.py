"""
predict.py
----------
Loads the trained model (model.pkl) and exposes a simple `predict_price(inputs)`
function that returns the estimated price and a +/-10% range.
"""

from pathlib import Path
import joblib
import pandas as pd

from backend.train_model import FEATURE_COLUMNS, DEFAULT_MODEL_PATH

# Global cache so we don't reload model.pkl from disk on every single request
_cached_model = None


def load_model(model_path: Path | str = DEFAULT_MODEL_PATH, force_reload: bool = False):
    """Load the trained scikit-learn pipeline from disk (and cache it)."""
    global _cached_model
    if _cached_model is None or force_reload:
        model_path = Path(model_path)
        if not model_path.exists():
            raise FileNotFoundError(
                f"Trained model not found at {model_path}. Run train_model.py first."
            )
        _cached_model = joblib.load(model_path)
    return _cached_model


def predict_price(inputs: dict) -> dict:
    """
    Predict property price from a dictionary of input features.

    Returns:
        {
            "estimate": int,       # Predicted price in INR
            "low": int,            # -10% lower bound in INR
            "high": int,           # +10% upper bound in INR
            "price_per_sqft": int  # Estimated price per sq ft
        }
    """
    model = load_model()

    # Copy inputs and apply sensible defaults for missing optional fields
    prop_type = str(inputs.get("property_type", "House"))
    land_sqft = float(inputs.get("land_area_sqft", 1200))
    built_up_sqft = float(inputs.get("built_up_sqft", 0 if prop_type == "Land" else land_sqft))

    # For pure Land, building-related fields should be 0
    if prop_type == "Land":
        built_up_sqft = 0.0
        bedrooms = 0
        bathrooms = 0
        age_years = 0
    else:
        bedrooms = int(inputs.get("bedrooms", 2))
        bathrooms = int(inputs.get("bathrooms", 2))
        age_years = int(inputs.get("age_years", 5))

    row = {
        "district": str(inputs["district"]),
        "area": str(inputs.get("area", "Town Center")),
        "property_type": prop_type,
        "land_area_sqft": land_sqft,
        "built_up_sqft": built_up_sqft,
        "bedrooms": bedrooms,
        "bathrooms": bathrooms,
        "age_years": age_years,
        "road_width_ft": float(inputs.get("road_width_ft", 30)),
        "near_bus_stand_km": float(inputs.get("near_bus_stand_km", 2.0)),
        "near_school_km": float(inputs.get("near_school_km", 1.5)),
        "near_hospital_km": float(inputs.get("near_hospital_km", 2.5)),
    }

    # Put the single row into a DataFrame matching the training column order
    df = pd.DataFrame([row])[FEATURE_COLUMNS]

    # Run prediction
    raw_estimate = float(model.predict(df)[0])
    estimate = max(100_000, int(round(raw_estimate / 1000) * 1000))
    low = int(round((estimate * 0.90) / 1000) * 1000)
    high = int(round((estimate * 1.10) / 1000) * 1000)

    # Calculate price per sq ft based on relevant area
    area_basis = built_up_sqft if (prop_type == "Apartment" and built_up_sqft > 0) else land_sqft
    price_per_sqft = int(round(estimate / max(area_basis, 1)))

    return {
        "estimate": estimate,
        "low": low,
        "high": high,
        "price_per_sqft": price_per_sqft,
    }
