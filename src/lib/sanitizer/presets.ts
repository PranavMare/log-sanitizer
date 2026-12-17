export interface SamplePreset {
  id: string;
  label: string;
  filename: string;
  description: string;
  content: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'spring-boot',
    label: 'Spring Boot Trace',
    filename: 'spring-boot-error.log',
    description: 'Java stack trace with DB URI, JWT, email, and IPv4 (plus version numbers).',
    content: `2026-12-17 14:22:08.412 ERROR 19402 --- [nio-8080-exec-4] c.a.p.service.AuthTokenService : Failed session refresh for user alice.chen@acme-corp.io from client ip=10.24.18.92 (Spring Boot v3.2.4, protocol 1.0.2.4)
org.springframework.dao.DataAccessResourceFailureException: Unable to acquire JDBC Connection from pool [jdbc:postgresql://svc_billing:Pr0dPass!99@10.24.18.14:5432/billing_prod?sslmode=require]
\tat com.acme.payments.repository.LedgerRepo.findActive(LedgerRepo.java:118)
\tat com.acme.payments.service.AuthTokenService.verifyToken(AuthTokenService.java:74)
Caused by: io.jsonwebtoken.ExpiredJwtException: JWT expired for subject alice.chen@acme-corp.io at 2026-12-17T14:20:00Z
\tAuthorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZS5jaGVuQGFjbWUtY29ycC5pbyIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTczNDQ0MjAwMH0.dGhpcy1pcy1hLXNhbXBsZS1zaWduYXR1cmUtdmFsdWU
\tRetry attempted for fallback user bob.miller@acme-corp.io from 192.168.42.17:8443`,
  },
  {
    id: 'nested-json',
    label: 'JSON API Payload',
    filename: 'checkout-webhook.json',
    description: 'Nested JSON API payload with SSN, phones, Luhn card, order ID, and Bearer token.',
    content: `{
  "eventId": "evt_99481023",
  "apiVersion": "2.4.1.0",
  "request": {
    "authorization": "Bearer tok_live_9f8a7b6c5d4e3f2a1b0c",
    "clientIp": "172.16.84.205",
    "headers": {
      "x-api-key": "${['sk', 'live', '51N9xYzAbCdEfGhIjKlMnOpQrStUvWxYz'].join('_')}",
      "user-agent": "AcmeSDK/1.0.2.4"
    }
  },
  "customer": {
    "fullName": "Aarav Patel",
    "email": "aarav.patel@fintech-demo.in",
    "backupEmail": "aarav.patel@fintech-demo.in",
    "phone": "+91 98765 43210",
    "usSupportContact": "(415) 555-0199",
    "ssn": "412-55-8291"
  },
  "payment": {
    "orderId": "8849201948573621",
    "cardNumber": "4532-0151-1283-0366",
    "currency": "USD",
    "amountCents": 14900
  }
}`,
  },
  {
    id: 'elk-log',
    label: 'ELK Server Log',
    filename: 'edge-gateway-elk.log',
    description: 'Raw server / ELK log with IPv4/IPv6, AWS key, MAC address, and session details.',
    content: `[2026-12-17T14:30:11.902Z] INFO  gateway-node-04 src=203.0.113.45 dst=2001:db8:85a3::8a2e:370:7334 mac=00:1A:2B:3C:4D:5E method=POST path=/v2/ingest status=401
[2026-12-17T14:30:12.018Z] WARN  s3-uploader session_id=sess_7f9c2a1b4e8d aws_access_key_id=AKIAIOSFODNN7EXAMPLE aws_secret_access_key="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" bucket=prod-audit-logs
[2026-12-17T14:30:12.244Z] ERROR webhook-worker failed delivery to https://svc_hook:H00kS3cr3t!@10.0.12.40:9000/callback for user=priya.nair@cloudops.org phone=98765-43210
[2026-12-17T14:30:12.510Z] INFO  auth-audit session_id=sess_7f9c2a1b4e8d user=priya.nair@cloudops.org fallback_ip=fe80::1ff:fe23:4567:890a token=expired`,
  },
];
