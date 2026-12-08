# OWASP ZAP DAST Setup Guide

## Overview

ByeBut uses OWASP ZAP (Zed Attack Proxy) for Dynamic Application Security Testing (DAST) to automatically detect security vulnerabilities in running applications.

## Quick Start

### GitHub Actions Integration

Already configured in `.github/workflows/owasp-zap.yml`:

**Triggers:**

- Push to main/develop branches
- Pull requests to main/develop
- Weekly schedule (Sundays at 2 AM UTC)
- Manual trigger (workflow_dispatch)

**Workflows:**

- **Full Scan**: Comprehensive security scan with all active rules
- **Baseline Scan**: Quick scan for critical vulnerabilities

### Local Scanning

#### Install OWASP ZAP

````bash
# macOS

brew install zaproxy

# Linux

sudo apt-get install zaproxy

# Windows
# Download from [https://www.zaproxy.org/download/](https://www.zaproxy.org/download/)

```text
#### Run Local Scan

```bash
# Start application

npm run dev:server

# Run ZAP baseline scan

zap-baseline.py -t [http://localhost:3102](http://localhost:3102)

# Run ZAP full scan

zap-full-scan.py -t [http://localhost:3102](http://localhost:3102)

```text
## Configuration

### Custom Rules

Custom rules are defined in `.zap/rules.tsv`:

```rule_id    status    reason
10021      ON        Cross Site Scripting (Reflected)
10020      ON        Cross Site Scripting (Stored)

```text
**Status values:**

- `ON`: Enable rule
- `OFF`: Disable rule
- `IGNORE`: Ignore rule

### Scan Configuration

**Baseline Scan:**

- Quick scan (5-10 minutes)
- Focuses on critical vulnerabilities
- Suitable for CI/CD pipelines

**Full Scan:**

- Comprehensive scan (30-60 minutes)
- Tests all active rules
- Suitable for weekly security audits

## Vulnerability Detection

### Critical Vulnerabilities

**XSS (Cross-Site Scripting):**

- Reflected XSS
- Stored XSS
- DOM-based XSS

**Injection:**

- SQL Injection
- Command Injection
- LDAP Injection
- XPath Injection

**Authentication:**

- Weak passwords
- Session fixation
- CSRF (Cross-Site Request Forgery)

**Data Exposure:**

- Information disclosure
- Sensitive data in URLs
- Missing security headers

### Medium Vulnerabilities

**Configuration:**

- Missing security headers
- Cookie security issues
- TLS/SSL issues

**Business Logic:**

- Privilege escalation
- Authorization bypass

### Low Vulnerabilities

**Best Practices:**

- Outdated libraries
- Missing cache controls
- Content type issues

## Interpreting Results

### Risk Levels

- **High (Red)**: Critical security issues, fix immediately
- **Medium (Orange)**: Security issues, fix soon
- **Low (Yellow)**: Minor issues, fix when possible
- **Informational (Blue)**: Best practices, consider implementing

### False Positives

If ZAP reports a false positive:

1. **Mark as False Positive** in ZAP UI
2. **Add to exclusions** in `.zap/rules.tsv`
3. **Document reason** for future reference

### Common False Positives

- **Authentication forms**: ZAP can't test protected endpoints
- **CSRF tokens**: ZAP may not handle dynamic tokens correctly
- **Rate limiting**: ZAP may trigger rate limiters

## CI/CD Integration

### GitHub Actions

The workflow automatically:

1. Starts the application
2. Runs ZAP scan
3. Uploads reports as artifacts
4. Fails if critical vulnerabilities found

### Manual Trigger

```bash
# Trigger from GitHub Actions UI
# Or using GitHub CLI

gh workflow run owasp-zap.yml

```text
## Best Practices

1. **Scan Staging First**: Never scan production without approval
2. **Fix Critical Issues**: Prioritize high-risk vulnerabilities
3. **Regular Scans**: Run weekly scans for continuous security
4. **Review Reports**: Manually review all findings
5. **Update Rules**: Keep ZAP and rules updated

## Troubleshooting

### Scan Fails

**Application Not Starting:**

- Check server logs
- Verify port availability
- Ensure dependencies installed

**ZAP Connection Issues:**

- Verify target URL is accessible
- Check firewall settings
- Ensure ZAP can reach the application

### High False Positive Rate

**Adjust Rules:**

- Disable noisy rules in `.zap/rules.tsv`
- Add exclusions for known safe endpoints
- Configure authentication for protected areas

### Slow Scans

**Optimize Scan:**

- Use baseline scan for CI/CD
- Limit scan scope to critical endpoints
- Reduce spider depth and duration

## Cost Estimation

### Self-hosted

- **Free**: OWASP ZAP is open-source
- **Infrastructure**: Your server costs
- **Maintenance**: Your time

### Cloud Services

- **OWASP ZAP Cloud**: Free tier available
- **Enterprise DAST**: Custom pricing

## Related Files

- `.github/workflows/owasp-zap.yml` - GitHub Actions workflow
- `.zap/rules.tsv` - Custom ZAP rules configuration
- `docs/OWASP_ZAP_SETUP.md` - This documentation

## Additional Resources

- [OWASP ZAP Documentation]([https://www.zaproxy.org/docs/](https://www.zaproxy.org/docs/))
- [OWASP Top 10]([https://owasp.org/www-project-top-ten/](https://owasp.org/www-project-top-ten/))
- [ZAP GitHub Actions]([https://github.com/zaproxy/action-full-scan](https://github.com/zaproxy/action-full-scan))
````
