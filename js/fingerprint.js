// A short code for a sketch, used to tell an untouched draft from one the player changed.
export const fingerprint = value => { let n = 5381; for (const c of JSON.stringify(value)) n = (n * 33 ^ c.charCodeAt(0)) >>> 0; return n.toString(36); };
