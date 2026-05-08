---
title: Architecture Overview
---

Pine Connect is implemented as a modular monolith. The API owns MCP gateway behavior, OAuth flows, connector management APIs, routing policy, audit writes, and generated OpenAPI documentation. The web app owns the user connector portal. The docs app owns human-readable service documentation and generated API reference pages.
