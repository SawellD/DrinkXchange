module.exports = {
  serverExternalPackages: ["better-sqlite3"],
  async rewrites() {
    return ["/live", "/verkauf", "/admin", "/highlight", "/debug"].map(
      (source) => ({ source, destination: "/" }),
    );
  },
};
