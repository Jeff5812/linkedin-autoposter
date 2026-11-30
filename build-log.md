# Build log

Drop quick notes here whenever you ship, fix, or learn something. Build posts
(Mondays and Thursdays) are written from these notes plus your recent public GitHub
commits. Each top-level `- ` bullet is one note; indented lines below it
belong to the same note. A note is used once, then skipped on later runs.

Rough is fine: what you did, what broke, what you learned, any numbers.
The writer only uses facts that are here, so the more concrete, the better.

Example:
- Got the QuickTill blue-green pipeline switching traffic on Azure.
  First attempt failed because the health check hit / instead of /health;
  the slot swap waited 10 min and timed out. Fixed the probe path and it now
  swaps in about 40s.

## Notes

