# ByeBut White-Label SDK

Official SDK for integrating ByeBut's digital wellness and parental control features into your application.

## Installation

### npm

```bash
npm install @byebut/sdk
```

### yarn

```bash
yarn add @byebut/sdk
```

### CDN

```html
<script src="https://cdn.byebut.com/sdk/byebut-sdk.js"></script>
```

## Quick Start

### TypeScript/JavaScript

```typescript
import { ByeButSDK } from '@byebut/sdk';

const sdk = new ByeButSDK({
  apiKey: 'your-api-key',
  organizationId: 'your-org-id',
  environment: 'production',
});

// Get organization branding
const branding = await sdk.getBranding();
console.log(branding.data.brandName);

// List devices
const devices = await sdk.listDevices();
console.log(devices.data);
```

### Widget Embed

```html
<div id="byebut-widget"></div>

<script src="https://cdn.byebut.com/widget/byebut-widget.js"></script>
<script>
  ByeButWidget.init({
    containerId: 'byebut-widget',
    organizationId: 'your-org-id',
    apiKey: 'your-api-key',
    widgetType: 'device-list',
    theme: 'light',
  });
</script>
```

## API Reference

### ByeButSDK

#### Constructor

```typescript
new ByeButSDK(config: SDKConfig)
```

**Parameters:**

- `apiKey` (string): Your API key from the partner portal
- `organizationId` (string): Your organization ID
- `environment` (optional): 'development' | 'staging' | 'production'
- `apiBaseUrl` (optional): Custom API base URL
- `timeout` (optional): Request timeout in milliseconds (default: 30000)

#### Methods

##### getBranding()

Get organization branding configuration.

```typescript
const result = await sdk.getBranding();
// Returns: SDKResponse<BrandingConfig>
```

##### listDevices()

List all devices for the organization.

```typescript
const result = await sdk.listDevices();
// Returns: SDKResponse<Device[]>
```

##### createDevice(input)

Create a new device.

```typescript
const result = await sdk.createDevice({
  name: 'Family iPad',
  platform: 'ios',
  metadata: { location: 'Living Room' },
});
// Returns: SDKResponse<Device>
```

##### getDevice(deviceId)

Get device details.

```typescript
const result = await sdk.getDevice('device-id');
// Returns: SDKResponse<Device>
```

##### pauseDevice(deviceId)

Pause a device.

```typescript
const result = await sdk.pauseDevice('device-id');
// Returns: SDKResponse<Device>
```

##### resumeDevice(deviceId)

Resume a device.

```typescript
const result = await sdk.resumeDevice('device-id');
// Returns: SDKResponse<Device>
```

##### listSchedules(deviceId)

List schedules for a device.

```typescript
const result = await sdk.listSchedules('device-id');
// Returns: SDKResponse<Schedule[]>
```

##### createSchedule(input)

Create a new schedule.

```typescript
const result = await sdk.createSchedule({
  deviceId: 'device-id',
  name: 'Bedtime',
  type: 'curfew',
  startTime: '21:00',
  endTime: '07:00',
  days: [1, 2, 3, 4, 5, 6, 0],
});
// Returns: SDKResponse<Schedule>
```

##### getUsageReport(deviceId, date?)

Get usage report for a device.

```typescript
const result = await sdk.getUsageReport('device-id', '2024-01-15');
// Returns: SDKResponse<UsageReport>
```

##### getOrganizationMetrics(from?, to?)

Get organization metrics.

```typescript
const result = await sdk.getOrganizationMetrics('2024-01-01', '2024-01-31');
// Returns: SDKResponse<OrganizationMetrics[]>
```

### ByeButWidget

#### Constructor

```typescript
new ByeButWidget(config: WidgetConfig)
```

**Parameters:**

- `containerId` (string): ID of the DOM element to mount the widget
- `organizationId` (string): Your organization ID
- `apiKey` (string): Your API key
- `widgetType` (string): 'device-list' | 'schedule-manager' | 'usage-report' | 'full-dashboard'
- `theme` (optional): 'light' | 'dark' | 'auto'
- `language` (optional): 'en' | 'es' | 'pt'
- `height` (optional): Widget height (default: '600px')
- `width` (optional): Widget width (default: '100%')

#### Methods

##### mount()

Mount the widget to the DOM.

```typescript
const widget = new ByeButWidget(config);
widget.mount();
```

##### unmount()

Unmount the widget from the DOM.

```typescript
widget.unmount();
```

##### sendData(data)

Send data to the widget.

```typescript
widget.sendData({ action: 'refresh' });
```

## Authentication

### API Key Authentication

All API requests require an API key in the header:

```bash
curl -H "X-API-Key: your-api-key" \
     -H "X-Tenant-ID: your-org-id" \
     https://api.byebut.com/api/public/v1/devices
```

### Getting Your API Key

1. Sign up as a partner at [partners.byebut.com](https://partners.byebut.com)
2. Create an organization
3. Generate an API key in the partner portal
4. Use the API key in your SDK initialization

## Error Handling

All SDK methods return a `SDKResponse<T>` object:

```typescript
interface SDKResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}
```

Example:

```typescript
const result = await sdk.createDevice({ name: 'Test', platform: 'ios' });

if (result.success) {
  console.log('Device created:', result.data);
} else {
  console.error('Error:', result.error.message);
}
```

## Rate Limiting

The public API has rate limits per organization:

- 1000 requests per minute
- 10,000 requests per hour

If you exceed the limit, you'll receive a `429 Too Many Requests` response.

## Webhooks

Configure webhooks in the partner portal to receive real-time updates:

- Device status changes
- Schedule activations
- Usage report updates

## Support

- Documentation: [docs.byebut.com](https://docs.byebut.com)
- API Reference: [api.byebut.com/docs](https://api.byebut.com/docs)
- Support: partners@byebut.com
