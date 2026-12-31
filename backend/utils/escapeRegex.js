// Escapes regex special characters so user-typed search text is matched
// literally — e.g. a search ending in "\" would otherwise make MongoDB throw
// "Regular expression is invalid".
const escapeRegex = (value) => String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export default escapeRegex;
