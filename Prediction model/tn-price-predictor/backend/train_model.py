"""
train_model.py
--------------
Beginner-friendly script to train the Tamil Nadu Land & House Price Predictor.

Steps:
1. Load the CSV dataset (default: data/tn_property_data.csv).
2. Separate input features (X) and target price (y).
3. Build a preprocessing + ML Pipeline (OneHotEncoder for text + RandomForestRegressor).
4. Split data into training (80%) and testing (20%) sets.
5. Train the model, evaluate MAE and R2 score, and print them in plain English.
6. Save the trained pipeline to model.pkl in the project root.
"""

from pathlib import Path
import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

# Project root directory (one level above backend/)
BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DATA_PATH = BASE_DIR / "data" / "tn_property_data.csv"
DEFAULT_MODEL_PATH = BASE_DIR / "model.pkl"

# Columns expected in the CSV dataset
CATEGORICAL_FEATURES = ["district", "area", "property_type"]
NUMERIC_FEATURES = [
    "land_area_sqft",
    "built_up_sqft",
    "bedrooms",
    "bathrooms",
    "age_years",
    "road_width_ft",
    "near_bus_stand_km",
    "near_school_km",
    "near_hospital_km",
]
FEATURE_COLUMNS = CATEGORICAL_FEATURES + NUMERIC_FEATURES
TARGET_COLUMN = "price_inr"


def train_and_save(
    csv_path: Path | str = DEFAULT_DATA_PATH,
    model_path: Path | str = DEFAULT_MODEL_PATH,
) -> dict:
    """Load data, train the Random Forest model, evaluate it, and save model.pkl."""
    csv_path = Path(csv_path)
    model_path = Path(model_path)

    # Step 1: Load the CSV dataset into a pandas DataFrame
    print(f"Loading dataset from: {csv_path}")
    df = pd.read_csv(csv_path)

    # Validate that all required columns are present
    required_cols = set(FEATURE_COLUMNS + [TARGET_COLUMN])
    missing_cols = required_cols - set(df.columns)
    if missing_cols:
        raise ValueError(f"CSV is missing required columns: {sorted(missing_cols)}")

    # Drop any rows with missing values in required columns
    df = df.dropna(subset=FEATURE_COLUMNS + [TARGET_COLUMN]).copy()
    if len(df) < 20:
        raise ValueError("Dataset needs at least 20 valid rows to train the model.")

    # Step 2: Split into input features (X) and target column (y)
    X = df[FEATURE_COLUMNS]
    y = df[TARGET_COLUMN].astype(float)

    # Step 3: Build a preprocessing + model pipeline
    # - OneHotEncoder turns text columns (district, area, property_type) into numbers.
    # - handle_unknown="ignore" prevents crashes if a new area name appears later.
    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
            ("num", "passthrough", NUMERIC_FEATURES),
        ]
    )

    # RandomForestRegressor combines many decision trees for accurate price predictions
    model = RandomForestRegressor(
        n_estimators=150,
        random_state=42,
        n_jobs=-1,
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("regressor", model),
        ]
    )

    # Step 4: Split into 80% training data and 20% testing data
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    # Step 5: Train the model on the training set
    print("Training RandomForestRegressor model...")
    pipeline.fit(X_train, y_train)

    # Evaluate on the unseen testing set
    predictions = pipeline.predict(X_test)
    mae = float(mean_absolute_error(y_test, predictions))
    r2 = float(r2_score(y_test, predictions))
    mae_lakhs = mae / 100_000

    # Print results in plain English so anyone can understand
    print("\n--- MODEL TRAINING COMPLETE ---")
    print(
        f"Mean Absolute Error (MAE): Rs. {mae:,.0f} (~{mae_lakhs:.2f} Lakhs)\n"
        f"  -> On average, predictions are within ~{mae_lakhs:.2f} Lakhs of the actual price."
    )
    print(
        f"R2 Score (Accuracy): {r2:.4f} ({r2 * 100:.1f}%)\n"
        f"  -> Closer to 100% means the model explains price variations very well."
    )

    # Step 6: Save the trained pipeline to model.pkl
    joblib.dump(pipeline, model_path)
    print(f"Saved trained model to: {model_path}\n")

    return {
        "rows_used": int(len(df)),
        "mae_inr": round(mae, 2),
        "mae_lakhs": round(mae_lakhs, 2),
        "r2_score": round(r2, 4),
    }


if __name__ == "__main__":
    train_and_save()
