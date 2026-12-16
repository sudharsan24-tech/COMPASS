# SQL in industry analytics

Source: https://www.postgresql.org/docs/current/queries.html
Licence: COMPASS original summary (CC BY 4.0), derived from PostgreSQL documentation
Note: Authored for COMPASS. Statements about industry practice are labelled as practice, not as measurement.

## Where SQL appears at work

SQL is the shared language of analytics, product reporting and data engineering. A student who can write a correct multi-table query can read a production schema, check a dashboard number and answer a business question without waiting for an engineer.

Typical tasks:
- Combine orders, customers and payments to compute revenue per month.
- Find users who signed up but never activated a feature.
- Compare cohorts by acquisition channel.
- Check that a reported metric matches the underlying table.

## Joins and NULL behaviour

An inner join keeps only matching rows. A left join keeps every row from the left table and fills missing right-side columns with NULL. A common mistake is to put a right-table filter in the WHERE clause after a left join, which silently turns it into an inner join. Put the condition in the join criteria instead.

Aggregate functions ignore NULL by default. `COUNT(*)` counts rows, while `COUNT(column)` counts non-NULL values. This difference is a frequent source of wrong dashboards.

## Window functions

Window functions compute a value across a set of rows without collapsing them. `ROW_NUMBER()` ranks within a partition, `SUM(...) OVER (PARTITION BY ...)` gives a running total, and `LAG()` compares a row with the previous row. They are the standard tool for retention, ranking and running-total questions.

## Query performance

An index speeds up a lookup when the query can use the leading column of the index. A leading-wildcard search such as `LIKE '%term'` cannot use a normal B-tree index. Reading the query plan with `EXPLAIN ANALYZE` shows whether the database scans a table or uses an index. Slow query diagnosis is a normal part of backend and analytics work.

## What to build to demonstrate the skill

1. Load a public dataset into PostgreSQL.
2. Write five queries that answer real questions, including one with a window function.
3. Add `EXPLAIN ANALYZE` output for one query before and after adding an index.
4. Put the queries and results in a repository with a short README.

This evidence is stronger than a list of SQL keywords on a resume.
