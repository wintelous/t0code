# Product usage data and diagnostics

T0 Code sends no usage data, crash or error reports, connection traces or agent feedback, at any
setting. There is no telemetry level to choose and nothing to turn off.

## Environment variables and managed policies

Upstream T3 Code's telemetry settings, environment variables (`T0CODE_TELEMETRY_TIER`,
`DO_NOT_TRACK` and others) and the managed policy's `"telemetry"` field are still read, so existing
configuration loads, but there is nothing left for them to control.

## What stays on your computer

- Server traces and logs are written to your own disk. **Settings → Maintenance → Diagnostics** shows them.
- **OpenTelemetry export** sends only to an endpoint that you configure, as described below.

## What other software sends

- The agents you run (Claude Code, Codex and others) send what their own vendors describe. T0 Code
  does not change that.
- If you connect this app to a machine that runs T3 Code, that machine follows its own telemetry
  setting.

## Export diagnostics to your own OpenTelemetry receiver

This sends traces, metrics, and logs to a receiver that you run. It is off until you enter an endpoint.

Open **Settings → Maintenance → Diagnostics** (per environment), enter OTLP HTTP endpoints (for example `http://localhost:4318/v1/traces`), save, and restart the server. Use **Test** to check the connection.

`T0CODE_OTLP_*_URL` and the standard `OTEL_EXPORTER_OTLP_*` variables override saved settings. For auth and protobuf, use `T0CODE_OTLP_HEADERS` / `T0CODE_OTLP_PROTOCOL=http/protobuf` or the standard `OTEL_EXPORTER_OTLP_*` equivalents.

Saved endpoints are sent without headers. For a receiver that needs auth headers, set its endpoint with `T0CODE_OTLP_*_URL` plus `T0CODE_OTLP_HEADERS`, or with `OTEL_EXPORTER_OTLP_ENDPOINT` / `OTEL_EXPORTER_OTLP_<SIGNAL>_ENDPOINT` plus the matching `OTEL_EXPORTER_OTLP_[<SIGNAL>_]HEADERS`.
