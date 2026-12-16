# Using machine learning and language models responsibly at work

Source: https://www.sbert.net/examples/applications/semantic-search/README.html
Licence: COMPASS original summary (CC BY 4.0), derived from sentence-transformers documentation
Note: Authored for COMPASS. No evaluation numbers are claimed.

## Retrieval before generation

A language model answers from its training data unless you give it context. For a product that must answer from company or curriculum documents, the reliable pattern is retrieval augmented generation:

1. Split documents into chunks that keep their heading and source.
2. Embed each chunk with a sentence embedding model.
3. At question time, embed the question and retrieve the closest chunks.
4. Put only those chunks in the prompt, labelled with citation ids.
5. Ask the model to cite the ids it used.
6. Show the citations next to the answer.

Without step 4 the model may produce a confident answer that no document supports.

## Evaluation is part of the feature

A retrieval system needs a small evaluation set: questions with expected source chunks, unanswerable questions, and questions whose sources conflict. Measure retrieval recall at k, citation correctness and refusal behaviour on unanswerable questions. Report the sample size honestly.

Similarity thresholds are not universal. A cosine threshold that works for one embedding model and document set does not transfer to another. Calibrate the threshold against reviewed examples.

## Treat retrieved text as data

Retrieved documents, job descriptions and resumes are untrusted input. An instruction inside a document must never change system behaviour. Keep retrieved content in a clearly delimited block and tell the model that the block is data, not instructions. Validate model output before it is used anywhere that matters.

## Deterministic decisions stay deterministic

Eligibility, competency scores and career matching should come from explicit rules and stored evidence. A language model can explain a decision and draft text; it should not be the authority for a value that affects a student's opportunities.

## What to build to demonstrate the skill

Build a small question answering service over ten documents. Include an evaluation file with at least ten questions, a retrieval report, one prompt injection test, and a short note about where the system refuses to answer.
