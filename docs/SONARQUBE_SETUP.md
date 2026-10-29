# SonarQube SAST Setup Guide

## Overview

ByeBut uses SonarQube for Static Application Security Testing (SAST) to automatically detect:

- **Security vulnerabilities**: SQL injection, XSS, command injection
- **Bugs**: Null pointer exceptions, resource leaks
- **Code smells**: Complex code, duplicated code, long functions
- **Coverage gaps**: Uncovered code paths

## Quick Start

### Option 1: SonarQube Cloud (SonarCloud)

1. **Create SonarCloud account**
   - Go to [https://sonarcloud.io](https://sonarcloud.io)
   - Sign up with GitHub
   - Create new project: `byebut-remix`

1. **Configure GitHub Secrets**
   - Go to repository Settings → Secrets and variables → Actions
   - Add `SONAR_TOKEN` (from SonarCloud project settings)
   - Add `SONAR_HOST_URL` = `[https://sonarcloud.io`](https://sonarcloud.io`)

1. **Run Scan**
   - Push to main/develop branch
   - GitHub Actions will automatically run SonarQube scan
   - View results at [https://sonarcloud.io/project/overview?id=byebut-remix](https://sonarcloud.io/project/overview?id=byebut-remix)

### Option 2: Self-hosted SonarQube

#### Docker Setup

````bash
docker run -d \
  --name sonarqube \
  -p 9000:9000 \
  -e SONAR_JDBC_URL="jdbc:postgresql://db:5432/sonar" \
  -e SONAR_JDBC_USERNAME=sonar \
  -e SONAR_JDBC_PASSWORD=sonar \
  -v sonarqube_data:/opt/sonarqube/data \
  -v sonarqube_extensions:/opt/sonarqube/extensions \
  sonarqube:lts-community

```text
#### Docker Compose Setup

```yaml
version: '3.8'
services:
  sonarqube:
    image: sonarqube:lts-community
    container_name: byebut-sonarqube
    ports:

      - '9000:9000'
    environment:

      - SONAR_JDBC_URL=jdbc:postgresql://db:5432/sonar
      - SONAR_JDBC_USERNAME=sonar
      - SONAR_JDBC_PASSWORD=sonar
    volumes:

      - sonarqube_data:/opt/sonarqube/data
      - sonarqube_extensions:/opt/sonarqube/extensions
    depends_on:

      - db

  db:
    image: postgres:13
    container_name: byebut-sonar-db
    environment:

      - POSTGRES_USER=sonar
      - POSTGRES_PASSWORD=sonar
      - POSTGRES_DB=sonar
    volumes:

      - postgresql_data:/var/lib/postgresql/data

volumes:
  sonarqube_data:
  sonarqube_extensions:
  postgresql_data:

```text
Start with:

```bash
docker-compose -f docker-compose.sonarqube.yml up -d

```text
Access at: [http://localhost:9000](http://localhost:9000) (default: admin/admin)

## Local Scanning

### Install SonarScanner

```bash
npm install -g sonar-scanner

```text
### Run Local Scan

```bash
# With coverage

npm run test:coverage
sonar-scanner \
  -Dsonar.projectKey=byebut-remix \
  -Dsonar.sources=server,landing-next/src \
  -Dsonar.host.url=[http://localhost:9000](http://localhost:9000) \
  -Dsonar.login=your-token

```text
### Using Project Properties

```bash
npm run test:coverage
sonar-scanner

```text
Configuration is in `sonar-project.properties`.

## Quality Gates

SonarQube uses Quality Gates to define code quality standards:

### Default Quality Gate

-Coverage on New Code: > 80%

- Duplicated Lines on New Code: < 3%
- Maintainability Rating on New Code: A
- Reliability Rating on New Code: A
- Security Rating on New Code: A
- Security Hotspots Reviewed: 100%

### Custom Quality Gate

Create custom quality gate in SonarQube UI:

- Go to Quality Profiles → Create
- Set custom thresholds for ByeBut project

## Security Rules

SonarQube detects security vulnerabilities:

### Critical Issues

- SQL Injection
- Command Injection)
- Cross-Site Scripting (XSS)
- Hard-coded credentials
- Weak cryptography

### Major Issues

- Path traversal
- LDAP injection
- XML injection
- Deserialization vulnerabilities

### Minor Issues

- Information disclosure
- Insufficient logging
- Error handling issues

## Integration with CI/CD

### GitHub Actions

Already configured in `.github/workflows/sonarqube.yml`:

```yaml
name: SonarQube SAST Scan
on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

```text
### Manual Trigger

```bash
git push origin main
# Or trigger manually from GitHub Actions UI

```text
## Interpreting Results

### Quality Profile

- **A**: Excellent code quality
- **B**: Good code quality
- **C**: Moderate code quality
- **D**: Poor code quality
- **E**: Very poor code quality

### Metrics

- **Bugs**: Potential bugs in code
- **Vulnerabilities**: Security vulnerabilities
- **Code Smells**: Maintainability issues
- **Coverage**: Test coverage percentage
- **Duplications**: Duplicated code blocks
- **Complexity**: Cyclomatic complexity

### Security Hotspots

Security-sensitive code that needs review:

- Authentication
- Authorization
- Cryptography
- Data validation
- Error handling

## Best Practices

1. **Fix Critical Issues First**: Prioritize security vulnerabilities
2. **Maintain High Coverage**: Aim for >80% test coverage
3. **Reduce Complexity**: Keep functions simple and focused
4. **Eliminate Duplicates**: Extract common code into utilities
5. **Review Hotspots**: Manually review security-sensitive code

## Troubleshooting

### Scan Fails

- Check SonarQube server is running
- Verify SONAR_TOKEN is valid
- Check network connectivity

### Coverage Not Showing

- Ensure tests generate coverage report
- Check `lcov.info` file exists in `coverage/` directory
- Verify `sonar.typescript.lcov.reportPaths` is correct

### High False Positives

- Adjust quality profile rules
- Mark issues as "False Positive" in SonarQube UI
- Configure exclusions in `sonar-project.properties`

## Cost Estimation

### SonarCloud

- **Free**: For open-source projects
- **Paid**: $10/month for private projects (up to 100k LOC)

### Self-hosted

- **Free**: Community edition
- **Enterprise**: Custom pricing

## Related Files

- `sonar-project.properties` - SonarQube configuration
- `.github/workflows/sonarqube.yml` - GitHub Actions workflow
- `docker-compose.sonarqube.yml` - Docker Compose setup (create if needed)
````
