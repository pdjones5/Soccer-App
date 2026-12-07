/*
  Firebase settings for phone sync (see README, "Phone sync").

  These values are not secret: they only say which Firebase project to use.
  What anyone can do with them is set by the security rules in
  firebase/firestore.rules: the iPad can only add data, and only the parent
  account can read it.

  Leave apiKey empty to turn sync off.
*/
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD-vmDeGpPWmmKvMGLLyqnhzET9SziqRFU',
  projectId: 'soccer-training-app-b9c69'
};
