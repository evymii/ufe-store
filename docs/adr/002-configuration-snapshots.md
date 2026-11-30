# ADR 002 — Published configuration snapshots

Customer-facing configuration is an immutable JSON snapshot (`ConfigurationRelease.snapshot`,
typed as `ProductConfiguration` in `@ums/shared`) rather than a live join over catalogue tables.

- Designs record `configVersion`; reopening a design loads that exact version, so later admin
  edits (removing a colour, replacing a logo) never corrupt existing designs.
- Orders (phase 6) will copy the snapshot into `OrderItem.configSnapshot` alongside the design
  version — historical orders stay reproducible.
- The draft remains relational (proper FKs, join tables, constraints) for editing and integrity.
- Publishing is idempotent-safe: identical drafts are rejected (`409`), comparison uses
  canonical JSON so Postgres `jsonb` key reordering does not create false diffs.

Open question: when a newer version is published, should open designs offer an "upgrade"? For
now designs stay on their version; migration tooling is deferred.
