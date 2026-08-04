# API Routes Documentation

**Generated automatically from code** - Last updated: 2026-08-02T05:53:39.811Z

## Overview

This document lists all API routes available in the backend server.

## Routes

### agent.ts

#### POST /command

- **File**: `agent.ts`
- **Method**: POST
- **Path**: /command

#### POST /insights

- **File**: `agent.ts`
- **Method**: POST
- **Path**: /insights

#### GET /status

- **File**: `agent.ts`
- **Method**: GET
- **Path**: /status

### auth.ts

#### POST /register

- **File**: `auth.ts`
- **Method**: POST
- **Path**: /register

#### POST /login

- **File**: `auth.ts`
- **Method**: POST
- **Path**: /login

#### GET /me

- **File**: `auth.ts`
- **Method**: GET
- **Path**: /me

#### POST /logout

- **File**: `auth.ts`
- **Method**: POST
- **Path**: /logout

#### POST /refresh

- **File**: `auth.ts`
- **Method**: POST
- **Path**: /refresh

### carbon.ts

#### GET /credentials

- **File**: `carbon.ts`
- **Method**: GET
- **Path**: /credentials

#### POST /credits

- **File**: `carbon.ts`
- **Method**: POST
- **Path**: /credits

#### GET /transactions

- **File**: `carbon.ts`
- **Method**: GET
- **Path**: /transactions

#### GET /report

- **File**: `carbon.ts`
- **Method**: GET
- **Path**: /report

#### POST /verify

- **File**: `carbon.ts`
- **Method**: POST
- **Path**: /verify

### carbonCredits.ts

#### GET /credits/search

- **File**: `carbonCredits.ts`
- **Method**: GET
- **Path**: /credits/search

#### POST /credits/purchase

- **File**: `carbonCredits.ts`
- **Method**: POST
- **Path**: /credits/purchase

#### GET /savings/calculate

- **File**: `carbonCredits.ts`
- **Method**: GET
- **Path**: /savings/calculate

#### GET /esg/report

- **File**: `carbonCredits.ts`
- **Method**: GET
- **Path**: /esg/report

### challenges.ts

#### GET /

- **File**: `challenges.ts`
- **Method**: GET
- **Path**: /

#### POST /

- **File**: `challenges.ts`
- **Method**: POST
- **Path**: /

#### PUT /:id

- **File**: `challenges.ts`
- **Method**: PUT
- **Path**: /:id

#### DELETE /:id

- **File**: `challenges.ts`
- **Method**: DELETE
- **Path**: /:id

### childDevices.ts

#### POST /register

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /register

#### GET /enforcement/rules

- **File**: `childDevices.ts`
- **Method**: GET
- **Path**: /enforcement/rules

#### POST /:device_id/heartbeat

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:device_id/heartbeat

#### POST /:device_id/commands/:command_id/ack

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:device_id/commands/:command_id/ack

#### POST /:device_id/commands

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:device_id/commands

#### GET /list

- **File**: `childDevices.ts`
- **Method**: GET
- **Path**: /list

#### GET /:id

- **File**: `childDevices.ts`
- **Method**: GET
- **Path**: /:id

#### POST /link-by-code

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /link-by-code

#### POST /:id/link

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:id/link

#### GET /:device_id/commands

- **File**: `childDevices.ts`
- **Method**: GET
- **Path**: /:device_id/commands

#### POST /:id/pause

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:id/pause

#### POST /:id/resume

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:id/resume

#### DELETE /:id

- **File**: `childDevices.ts`
- **Method**: DELETE
- **Path**: /:id

#### GET /:id/screen-time

- **File**: `childDevices.ts`
- **Method**: GET
- **Path**: /:id/screen-time

#### POST /:id/add-extra-time

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:id/add-extra-time

#### POST /:device_id/reconcile

- **File**: `childDevices.ts`
- **Method**: POST
- **Path**: /:device_id/reconcile

### co2.ts

#### POST /calculate

- **File**: `co2.ts`
- **Method**: POST
- **Path**: /calculate

### consent.ts

#### GET /status

- **File**: `consent.ts`
- **Method**: GET
- **Path**: /status

#### POST /accept

- **File**: `consent.ts`
- **Method**: POST
- **Path**: /accept

#### POST /revoke

- **File**: `consent.ts`
- **Method**: POST
- **Path**: /revoke

### devices.ts

#### POST /register

- **File**: `devices.ts`
- **Method**: POST
- **Path**: /register

#### GET /

- **File**: `devices.ts`
- **Method**: GET
- **Path**: /

#### GET /:id

- **File**: `devices.ts`
- **Method**: GET
- **Path**: /:id

#### PUT /:id

- **File**: `devices.ts`
- **Method**: PUT
- **Path**: /:id

#### POST /:id/pause

- **File**: `devices.ts`
- **Method**: POST
- **Path**: /:id/pause

#### POST /:id/resume

- **File**: `devices.ts`
- **Method**: POST
- **Path**: /:id/resume

#### DELETE /:id

- **File**: `devices.ts`
- **Method**: DELETE
- **Path**: /:id

#### GET /:id/enforcement-status

- **File**: `devices.ts`
- **Method**: GET
- **Path**: /:id/enforcement-status

### downloads.ts

#### GET /info

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /info

#### GET /windows/byebut-agent.exe

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /windows/byebut-agent.exe

#### GET /windows/byebut-agent.msi

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /windows/byebut-agent.msi

#### GET /windows/exe

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /windows/exe

#### GET /windows/msi

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /windows/msi

#### GET /mac/byebut-agent.dmg

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /mac/byebut-agent.dmg

#### GET /mac

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /mac

#### GET /linux/byebut-agent.AppImage

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /linux/byebut-agent.AppImage

#### GET /linux/byebut-agent.deb

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /linux/byebut-agent.deb

#### GET /linux/appimage

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /linux/appimage

#### GET /linux/deb

- **File**: `downloads.ts`
- **Method**: GET
- **Path**: /linux/deb

### habits.ts

#### GET /

- **File**: `habits.ts`
- **Method**: GET
- **Path**: /

#### POST /:id/claim

- **File**: `habits.ts`
- **Method**: POST
- **Path**: /:id/claim

#### POST /reset

- **File**: `habits.ts`
- **Method**: POST
- **Path**: /reset

### leaderboard.ts

#### GET /

- **File**: `leaderboard.ts`
- **Method**: GET
- **Path**: /

#### GET /coins

- **File**: `leaderboard.ts`
- **Method**: GET
- **Path**: /coins

### me.ts

#### GET /export

- **File**: `me.ts`
- **Method**: GET
- **Path**: /export

#### POST /request-deletion

- **File**: `me.ts`
- **Method**: POST
- **Path**: /request-deletion

#### GET /deletion-status

- **File**: `me.ts`
- **Method**: GET
- **Path**: /deletion-status

#### POST /cancel-deletion

- **File**: `me.ts`
- **Method**: POST
- **Path**: /cancel-deletion

### medals.ts

#### GET /

- **File**: `medals.ts`
- **Method**: GET
- **Path**: /

#### POST /:id/progress

- **File**: `medals.ts`
- **Method**: POST
- **Path**: /:id/progress

#### POST /:id/claim

- **File**: `medals.ts`
- **Method**: POST
- **Path**: /:id/claim

### messages.ts

#### GET /

- **File**: `messages.ts`
- **Method**: GET
- **Path**: /

#### POST /

- **File**: `messages.ts`
- **Method**: POST
- **Path**: /

#### POST /:id/claim

- **File**: `messages.ts`
- **Method**: POST
- **Path**: /:id/claim

#### POST /:id/reply

- **File**: `messages.ts`
- **Method**: POST
- **Path**: /:id/reply

### migrations.ts

#### POST /execute

- **File**: `migrations.ts`
- **Method**: POST
- **Path**: /execute

### notifications.ts

#### POST /send

- **File**: `notifications.ts`
- **Method**: POST
- **Path**: /send

#### GET /preferences

- **File**: `notifications.ts`
- **Method**: GET
- **Path**: /preferences

#### PUT /preferences

- **File**: `notifications.ts`
- **Method**: PUT
- **Path**: /preferences

#### GET /history

- **File**: `notifications.ts`
- **Method**: GET
- **Path**: /history

#### POST /connectivity-alert

- **File**: `notifications.ts`
- **Method**: POST
- **Path**: /connectivity-alert

### organizations.ts

#### POST /

- **File**: `organizations.ts`
- **Method**: POST
- **Path**: /

#### GET /

- **File**: `organizations.ts`
- **Method**: GET
- **Path**: /

#### GET /:id

- **File**: `organizations.ts`
- **Method**: GET
- **Path**: /:id

#### PUT /:id

- **File**: `organizations.ts`
- **Method**: PUT
- **Path**: /:id

#### DELETE /:id

- **File**: `organizations.ts`
- **Method**: DELETE
- **Path**: /:id

#### GET /:id/metrics

- **File**: `organizations.ts`
- **Method**: GET
- **Path**: /:id/metrics

#### GET /:id/esg-report

- **File**: `organizations.ts`
- **Method**: GET
- **Path**: /:id/esg-report

#### POST /:id/members

- **File**: `organizations.ts`
- **Method**: POST
- **Path**: /:id/members

#### PUT /:id/members/:userId

- **File**: `organizations.ts`
- **Method**: PUT
- **Path**: /:id/members/:userId

#### DELETE /:id/members/:userId

- **File**: `organizations.ts`
- **Method**: DELETE
- **Path**: /:id/members/:userId

### payments.ts

#### GET /config

- **File**: `payments.ts`
- **Method**: GET
- **Path**: /config

#### POST /subscription-plan

- **File**: `payments.ts`
- **Method**: POST
- **Path**: /subscription-plan

#### GET /subscription/status

- **File**: `payments.ts`
- **Method**: GET
- **Path**: /subscription/status

#### POST /checkout

- **File**: `payments.ts`
- **Method**: POST
- **Path**: /checkout

#### POST /webhook

- **File**: `payments.ts`
- **Method**: POST
- **Path**: /webhook

### performance.ts

#### POST /report

- **File**: `performance.ts`
- **Method**: POST
- **Path**: /report

#### GET /summary

- **File**: `performance.ts`
- **Method**: GET
- **Path**: /summary

#### GET /core-web-vitals

- **File**: `performance.ts`
- **Method**: GET
- **Path**: /core-web-vitals

### quests.ts

#### GET /

- **File**: `quests.ts`
- **Method**: GET
- **Path**: /

#### PUT /:id

- **File**: `quests.ts`
- **Method**: PUT
- **Path**: /:id

#### POST /:id/complete

- **File**: `quests.ts`
- **Method**: POST
- **Path**: /:id/complete

### relay.ts

#### POST /session

- **File**: `relay.ts`
- **Method**: POST
- **Path**: /session

#### GET /session/:id/stats

- **File**: `relay.ts`
- **Method**: GET
- **Path**: /session/:id/stats

#### POST /session/:id/close

- **File**: `relay.ts`
- **Method**: POST
- **Path**: /session/:id/close

#### GET /sessions

- **File**: `relay.ts`
- **Method**: GET
- **Path**: /sessions

### rewards.ts

#### GET /

- **File**: `rewards.ts`
- **Method**: GET
- **Path**: /

#### POST /

- **File**: `rewards.ts`
- **Method**: POST
- **Path**: /

#### POST /:id/approve

- **File**: `rewards.ts`
- **Method**: POST
- **Path**: /:id/approve

### schedules.ts

#### GET /:deviceId

- **File**: `schedules.ts`
- **Method**: GET
- **Path**: /:deviceId

#### POST /

- **File**: `schedules.ts`
- **Method**: POST
- **Path**: /

#### PUT /:id

- **File**: `schedules.ts`
- **Method**: PUT
- **Path**: /:id

#### DELETE /:id

- **File**: `schedules.ts`
- **Method**: DELETE
- **Path**: /:id

#### POST /:id/activate

- **File**: `schedules.ts`
- **Method**: POST
- **Path**: /:id/activate

#### POST /:id/deactivate

- **File**: `schedules.ts`
- **Method**: POST
- **Path**: /:id/deactivate

### sso.ts

#### GET /providers

- **File**: `sso.ts`
- **Method**: GET
- **Path**: /providers

#### GET /providers/:provider

- **File**: `sso.ts`
- **Method**: GET
- **Path**: /providers/:provider

#### GET /oauth-url

- **File**: `sso.ts`
- **Method**: GET
- **Path**: /oauth-url

#### POST /link

- **File**: `sso.ts`
- **Method**: POST
- **Path**: /link

#### POST /enterprise/configure

- **File**: `sso.ts`
- **Method**: POST
- **Path**: /enterprise/configure

### state.ts

#### GET /

- **File**: `state.ts`
- **Method**: GET
- **Path**: /

#### PUT /

- **File**: `state.ts`
- **Method**: PUT
- **Path**: /

#### POST /initialize

- **File**: `state.ts`
- **Method**: POST
- **Path**: /initialize

#### GET /members

- **File**: `state.ts`
- **Method**: GET
- **Path**: /members

#### PUT /members/:id

- **File**: `state.ts`
- **Method**: PUT
- **Path**: /members/:id

#### GET /transactions

- **File**: `state.ts`
- **Method**: GET
- **Path**: /transactions

### swarm.ts

#### GET /status

- **File**: `swarm.ts`
- **Method**: GET
- **Path**: /status

#### GET /decisions

- **File**: `swarm.ts`
- **Method**: GET
- **Path**: /decisions

#### GET /autonomy

- **File**: `swarm.ts`
- **Method**: GET
- **Path**: /autonomy

#### POST /autonomy

- **File**: `swarm.ts`
- **Method**: POST
- **Path**: /autonomy

#### POST /dispatch

- **File**: `swarm.ts`
- **Method**: POST
- **Path**: /dispatch

#### POST /decisions/:id/approve

- **File**: `swarm.ts`
- **Method**: POST
- **Path**: /decisions/:id/approve

#### POST /decisions/:id/feedback

- **File**: `swarm.ts`
- **Method**: POST
- **Path**: /decisions/:id/feedback

#### POST /feedback

- **File**: `swarm.ts`
- **Method**: POST
- **Path**: /feedback

### webhooks.ts

#### POST /track

- **File**: `webhooks.ts`
- **Method**: POST
- **Path**: /track

#### GET /logs

- **File**: `webhooks.ts`
- **Method**: GET
- **Path**: /logs

