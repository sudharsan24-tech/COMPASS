# Python for data work

Source: https://docs.python.org/3/ and https://pandas.pydata.org/docs/
Licence: COMPASS original summary (CC BY 4.0), derived from the official documentation
Note: Authored for COMPASS. Statements about industry practice are labelled as practice, not as measurement.

## Why Python appears in analytics roles

Python is the scripting layer around data work: it reads files, cleans tables, calls a database, runs a statistical test and writes a chart. A data analyst does not need to build software systems, but does need to write a short, correct script that another person can read and rerun.

Typical tasks:
- Load a CSV or a SQL query result into a DataFrame.
- Fix missing values, wrong types and duplicate rows before any analysis.
- Group and aggregate to answer one business question.
- Save a clean table or a chart for a report.

## Cleaning data with pandas

A DataFrame is a table with named columns. The usual cleaning sequence is:

1. `df.info()` and `df.head()` to see types and shape.
2. `df.isna().sum()` to count missing values per column.
3. `df.drop_duplicates()` for duplicate rows.
4. `pd.to_datetime(df["date"], errors="coerce")` for dates that arrive as text.
5. `df["amount"].fillna(0)` or `df.dropna(subset=["customer_id"])` depending on whether the missing value means zero or unknown.

The important judgement is not the function name. It is deciding whether a missing value means zero, unknown, or "not applicable", because that choice changes every number downstream.

## Grouping and joining

`df.groupby("month")["revenue"].sum()` answers "revenue per month". `df.merge(other, on="customer_id", how="left")` is the pandas equivalent of a left join, and it has the same trap: filtering the right table after a left merge can drop the rows you meant to keep.

## Reproducibility

A script that cannot be rerun is not an analysis. Keep the input path, the cleaning steps and the output in one file. Pin library versions in `requirements.txt`. Never edit the raw file in place; write a new cleaned file.

## What to build to demonstrate the skill

A small, honest project: take a public dataset, document the cleaning decisions, answer three questions with grouped tables, and write one paragraph per question explaining what the number means and what it does not prove. A notebook with a clear README is stronger evidence than a large unfinished project.
