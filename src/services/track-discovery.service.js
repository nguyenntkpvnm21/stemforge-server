// Read-time normalization only: existing Track metadata is never rewritten.
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitGenres(value) {
  return typeof value === 'string' ? value.split(/[,/]/).map(part => part.trim()).filter(Boolean) : [];
}

function parseMusicalKey(value) {
  const match = /^([a-g])\s*([#b\u266f\u266d]?)\s*(major|maj|minor|min|m)?$/i.exec(value.trim());
  if (!match) return null;
  const accidental = match[2].replace('\u266f', '#').replace('\u266d', 'b').toLowerCase();
  return {
    note: match[1].toUpperCase() + accidental,
    minor: /^(?:m|min|minor)$/i.test(match[3] || ''),
  };
}

function genrePattern(value) {
  // Whole comma/slash-delimited components, not arbitrary substrings (Pop != Disco-Pop).
  return '(?:^|[,/])\\s*' + escapeRegex(value) + '\\s*(?:[,/]|$)';
}

function keyPattern(value) {
  const key = parseMusicalKey(value);
  if (!key) return '^' + escapeRegex(value) + '$';
  const accidental = key.note.slice(1);
  const note = key.note[0] + (accidental === '#' ? '\\s*[#\u266f]' : accidental === 'b' ? '\\s*[b\u266d]' : '');
  return '^\\s*' + note + '\\s*' + (key.minor ? '(?:m|min|minor)' : '(?:maj|major)?') + '\\s*$';
}

function filterOptions(genres, keys) {
  function unique(values) {
    const sorted = values.filter(value => typeof value === 'string' && value.trim() && !value.includes('\u0000'))
      .map(value => value.trim()).sort((a, b) => a.localeCompare(b, 'en'));
    return [...new Map(sorted.map(value => [value.toLowerCase(), value])).values()]
      .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  }
  return {
    genres: unique(genres.flatMap(splitGenres)),
    keys: unique(keys.filter(value => typeof value === 'string').map(value => {
      const key = parseMusicalKey(value);
      return key ? key.note + (key.minor ? ' minor' : ' major') : value;
    })),
  };
}

module.exports = { escapeRegex, splitGenres, parseMusicalKey, genrePattern, keyPattern, filterOptions };
