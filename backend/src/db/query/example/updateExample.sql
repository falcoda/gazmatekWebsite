/* @name updateExample */
-- Partially update a non-deleted example. An omitted field keeps its current
-- value: `name` is replaced only when provided, and `description` only when
-- :descriptionProvided is true (so an explicit null clears it).
UPDATE examples
SET name = COALESCE(:name, name),
    description = CASE WHEN :descriptionProvided! THEN :description ELSE description END,
    updated_at = NOW()
WHERE example_id = :exampleId!
AND deleted_at IS NULL
RETURNING example_id, name, description, created_at
;
