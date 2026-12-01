export const MOCK_TOKEN_RESPONSE = {
  access:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ0b2tlbl90eXBlIjoiYWNjZXNzIiwiZXhwIjo0MTAyNDQ0ODAwLCJpYXQiOjE3MzI4NDAwMDAsImp0aSI6ImFsdGlzaWduYWwtZTJlLWFjY2VzcyIsInVzZXJfaWQiOjF9.mock_sig_altisignal_e2e_access",
  refresh:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ0b2tlbl90eXBlIjoicmVmcmVzaCIsImV4cCI6NDEwNTAzNjgwMCwiaWF0IjoxNzMyODQwMDAwLCJqdGkiOiJhbHRpc2lnbmFsLWUyZS1yZWZyZXNoIiwidXNlcl9pZCI6MX0.mock_sig_altisignal_e2e_refresh",
};

export const MOCK_PROFILE = {
  id: 1,
  username: "tester",
  email: "test@example.com",
  role: "contributor",
  reputation_weight: 1.0,
  total_measurements: 150,
};

export const MOCK_CELLS_RESPONSE = {
  type: "FeatureCollection",
  features: [
    {
      id: 1,
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [78.3489, 17.4401],
      },
      properties: {
        h3_index: "8860a25997fffff",
        altitude_band: "60",
        count: 54,
        mean_rsrp: -88.5,
        p10_rsrp: -102.0,
        p50_rsrp: -87.0,
        variance_rsrp: 34.2,
        mean_rsrq: -9.5,
        mean_sinr: 11.2,
        fraction_below_threshold: 0.08,
        confidence: 0.54,
        updated_at: "2026-11-28T10:15:00Z",
      },
    },
    {
      id: 2,
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [78.3612, 17.4518],
      },
      properties: {
        h3_index: "8860a25993fffff",
        altitude_band: "60",
        count: 38,
        mean_rsrp: -101.4,
        p10_rsrp: -114.2,
        p50_rsrp: -100.5,
        variance_rsrp: 48.7,
        mean_rsrq: -12.1,
        mean_sinr: 4.3,
        fraction_below_threshold: 0.32,
        confidence: 0.38,
        updated_at: "2026-11-28T10:16:00Z",
      },
    },
    {
      id: 3,
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [78.3725, 17.4604],
      },
      properties: {
        h3_index: "8860a25981fffff",
        altitude_band: "60",
        count: 72,
        mean_rsrp: -115.6,
        p10_rsrp: -124.8,
        p50_rsrp: -115.0,
        variance_rsrp: 29.5,
        mean_rsrq: -15.4,
        mean_sinr: -2.1,
        fraction_below_threshold: 0.78,
        confidence: 0.72,
        updated_at: "2026-11-28T10:17:00Z",
      },
    },
  ],
};

export const MOCK_GAP_RESPONSE = [
  {
    h3_index: "8860a25981fffff",
    altitude_band: "60",
    ground_rsrp: -78.2,
    altitude_rsrp: -115.6,
    delta_rsrp: 37.4,
    lon: 78.3725,
    lat: 17.4604,
    confidence: 0.72,
  },
];
