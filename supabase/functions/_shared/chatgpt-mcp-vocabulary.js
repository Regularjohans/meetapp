// Wanna Join? vocabulary for ChatGPT searches only.
// You can edit the words in quotes below. This does not rename app categories.
//
// Left side: an existing Wanna Join? category, spelled exactly as in the app.
// Right side: alternative words/phrases people might use for that category.
// Keep quotes around every phrase and commas between phrases/rows.
// Matching ignores capitalization and accents; phrases match as a whole.
//
// Example: add 'walking partner' inside the Walk list.
// After editing: run npm test, then redeploy ONLY chatgpt-mcp.
// Local edits do not change the deployed ChatGPT connection automatically.

export const MCP_SEARCH_ALIASES = {
  Walk: ['walking buddy', 'walk buddy', 'go for a walk'],
  Workout: ['workout buddy', 'gym buddy', 'training partner'],
  Gym: ['gym buddy'],
  Companion: ['company', 'someone to hang out with', 'companion for an hour'],
  Social: ['hang out', 'hangout', 'meet people'],
  'Drink / Coffee': ['coffee buddy', 'grab a coffee'],
};
