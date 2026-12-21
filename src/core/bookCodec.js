function defaultId(number, term) {
  return "bbdc-" + String(number).padStart(4, "0") + "-" + term;
}

// The source JSON is also used by the data maintenance scripts. Only Vite's reader
// import uses the compact representation. Unexpected or non-default fields round-trip.
export function packBook({ chapters, ...metadata }) {
  const { source, exam } = chapters[0].words[0];
  let number = 0;
  const packed = chapters.map(({ words, ...chapter }) => ({
    ...chapter,
    words: words.map(word => {
      const { id, term, pos, meaning, phonetic, phoneticUs, ...extra } = word;
      if (extra.order === ++number) delete extra.order;
      if (extra.source === source) delete extra.source;
      if (extra.exam === exam) delete extra.exam;
      if (extra.phoneticUk === phoneticUs) delete extra.phoneticUk;
      const raw = [pos, meaning].filter(Boolean).join(" ");
      if (extra.rawMeaning === raw) delete extra.rawMeaning;
      if (extra.collins === raw) delete extra.collins;
      for (const field of ["examples", "roots", "derivatives", "synonyms"]) {
        if (Array.isArray(extra[field]) && !extra[field].length) delete extra[field];
      }
      if (id !== defaultId(number, term)) extra.id = id;
      const row = [term, pos, meaning, phonetic, phoneticUs];
      if (Object.keys(extra).length) row.push(extra);
      return row;
    }),
  }));
  return { metadata, source, exam, packed };
}

export function unpackBook(data) {
  if (!data.packed) return data;
  const { source, exam, metadata } = data;
  let order = 0;
  const chapters = data.packed.map(({ words, ...chapter }) => ({
    ...chapter,
    words: words.map(([term, pos, meaning, phonetic, phoneticUs, extra]) => {
      const rawMeaning = pos ? pos + " " + meaning : meaning;
      return {
        id: defaultId(++order, term), order, term, pos, meaning, phonetic, phoneticUs, phoneticUk: phoneticUs,
        rawMeaning, collins: rawMeaning, source, exam,
        examples: [], roots: [], derivatives: [], synonyms: [], ...extra,
      };
    }),
  }));
  return { ...metadata, chapters };
}
