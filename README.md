# Co-op the Classics game library

The desktop launcher checks this versioned index via https://cooptheclassics.com/api/launcher/v1/library.json. Each kit points to a tagged GitHub release and includes its SHA-256 digest. Private kits require separate repository access. No game files, BIOS images, keys or credentials belong here.

Maintainers update library.json, increment revision, then sign the exact file bytes with the launcher release key using Tauri signer sign. Commit library.json and library.json.sig together. Clients verify both the catalog signature and the platform-specific archive hash. Keep existing release tags immutable. Use a new version for each change to a kit.
