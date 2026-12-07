/* Admissions Review Round 2 — settings you can edit directly on GitHub. */
window.ARC_CONFIG = {
  title: 'Admissions Review Round 2',
  subtitle: 'Network Science PhD',

  // Link shown under each applicant's name. Use {appRefId} and/or {personRefId}
  // where the applicant's ID goes. Leave empty ('') until you have the format.
  // A "Slate URL" column in the spreadsheet, if present, overrides this.
  slateUrlTemplate: 'https://enroll.northeastern.edu/manage/reader/?r=%2fmanage%2freader&b=77ad99eb-96c3-474d-ba07-dd461491d3ec&tab=queue',

  // The encrypted applicant file made by setup.html.
  dataFile: 'applicants.enc.json',

  // Paste your Firebase web app config here (Project settings > Your apps).
  // If left as null, notes are saved only in each reviewer's own browser.
  firebaseConfig: {

  apiKey: "AIzaSyC1gyQwhAUCLzWEj7Zrh5XrbnY8vwbP9gs",

  authDomain: "admissions-review-round-2.firebaseapp.com",

  projectId: "admissions-review-round-2",

  storageBucket: "admissions-review-round-2.firebasestorage.app",

  messagingSenderId: "261019174823",

  appId: "1:261019174823:web:c48f4c40951170af6f9882"

}
,

  // Firestore collection where encrypted notes are stored.
  notesCollection: 'admissions_round2_notes'
};
