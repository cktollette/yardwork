// Every test runs in Texas time (where the app's users are), whatever the
// machine's zone: weeks, seasons, and the reminder are local-time rules
// (D-109), so an unpinned zone makes date tests pass or fail by machine.
// Set before the test workers start, so they inherit it. To probe another
// zone, run with JEST_TZ, e.g. `JEST_TZ=Pacific/Auckland npx jest`.
module.exports = async () => {
  process.env.TZ = process.env.JEST_TZ || 'America/Chicago';
};
