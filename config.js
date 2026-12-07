/* Admissions Review Round 2 — settings you can edit directly on GitHub. */
window.ARC_CONFIG = {
  title: 'Admissions Review Round 2',
  subtitle: 'Network Science PhD',

  // Link shown under each applicant's name. Use {appRefId} and/or {personRefId}
  // where the applicant's ID goes. Leave empty ('') until you have the format.
  // A "Slate URL" column in the spreadsheet, if present, overrides this.
  slateUrlTemplate: '',

  // The encrypted applicant file made by setup.html.
  dataFile: 'applicants.enc.json',

  // Paste your Firebase web app config here (Project settings > Your apps).
  // If left as null, notes are saved only in each reviewer's own browser.
  firebaseConfig: null,

  // Firestore collection where encrypted notes are stored.
  notesCollection: 'admissions_round2_notes'
};
