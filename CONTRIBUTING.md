# Contributing to Diamon

Thanks for your interest in helping build the trust layer for agentic AI.

## How to Contribute

### Specification (SPEC.md)
The Diamon file format is designed to be a standard. If you see ambiguities, edge cases, or missing scenarios in the spec, open an issue or PR.

### Core Framework
The platform-agnostic code lives in `src/diamon/`. Changes here should:
- Have zero platform-specific dependencies
- Include tests
- Maintain backward compatibility with SPEC.md v1.x

### OpenClaw Integration
The OpenClaw-specific code lives in `src/hooks/` and `src/tools/`. These are reference implementations — they demonstrate how to integrate with a real agent platform.

### Porting Guides
If you've integrated Diamon into another platform, add your experience to `PORTING.md` or create a dedicated guide in `docs/`.

### Examples
Real-world usage scenarios are valuable. Add them to `docs/EXAMPLES.md`.

## Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Build
npm run build

# Lint
npm run lint
```

## Pull Request Guidelines

1. Keep PRs focused — one feature or fix per PR
2. Update relevant documentation
3. Add tests for new functionality
4. Don't break existing DIAMON.md parsing

## Code of Conduct

Be respectful, be constructive, be curious. We're building infrastructure for trust — that starts with how we treat each other.

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
