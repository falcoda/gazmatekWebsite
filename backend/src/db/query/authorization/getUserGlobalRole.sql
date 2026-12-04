/* @name getUserGlobalRole */
-- Global platform role of a user, used by requireRole().
SELECT role
FROM users
WHERE user_id = :userId!;
