---
title: MCP Endpoint Notes
---

## Transport contract

`POST /mcp` is the remote MCP HTTP transport endpoint. It accepts MCP JSON-RPC requests and requires a Pine Connect MCP bearer token issued by the Pine Connect OAuth flow.

## Runtime discovery

The OpenAPI page documents the HTTP boundary. Runtime MCP tools and input schemas are discovered through MCP `tools/list` and are policy-filtered per authenticated user.

## Security handling

Never copy MCP access tokens, session cookies, auth codes, deep-link sessions, or provider tokens into docs, tickets, screenshots, or logs.
