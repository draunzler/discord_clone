#!/usr/bin/env python3
"""
Generate a secure JWT secret for your application.
Run this script and copy the output to your .env file.
"""
import secrets

# Generate a cryptographically secure random string
jwt_secret = secrets.token_urlsafe(64)

print("=" * 70)
print("SECURE JWT SECRET GENERATED")
print("=" * 70)
print()
print("Copy the following line to your backend/.env file:")
print()
print(f"JWT_SECRET={jwt_secret}")
print()
print("=" * 70)
print()
print("IMPORTANT: Keep this secret secure and never commit it to git!")
print("=" * 70)

