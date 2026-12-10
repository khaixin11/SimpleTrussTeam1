import hashlib
import hmac
import secrets
from models import User

ITERATIONS = 600000  # hashing is slow on purpose; the number is stored in each hash so it can change later


class AuthService:
    def __init__(self, repo):
        self.repo = repo
        self.dummy_hash = self.hash_password("not-a-real-password")  # used when the email is unknown (see login)

    # Salted PBKDF2 hash, stored as "iterations:salt:hash" (we never store the real password)
    def hash_password(self, password, salt=None, iterations=ITERATIONS):
        salt = salt or secrets.token_hex(8)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), iterations)
        return f"{iterations}:{salt}:{digest.hex()}"

    # Hash the typed password the same way as the stored one and compare
    def check_password(self, password, stored_hash):
        iterations, salt, _ = stored_hash.split(":")
        return hmac.compare_digest(self.hash_password(password, salt, int(iterations)), stored_hash)

    # Make a login token for this user (the database remembers it)
    def make_token(self, user):
        token = secrets.token_hex(16)
        self.repo.save_token(token, user.id)
        return {"token": token, "user": user.to_private_dict()}

    # Create a Client account and log it in; ValueError if the email is taken (the database checks)
    def register(self, name, email, password):
        user = User(None, name.strip(), "Client", email.strip().lower(), self.hash_password(password))
        self.repo.save_user(user)
        return self.make_token(user)

    # Make the first Admin from ADMIN_EMAIL / ADMIN_PASSWORD (in backend/.env). Returns a short message to print.
    # It never promotes an account that already exists, so nobody can grab Admin by registering that email first.
    def create_admin_if_missing(self, email, password):
        if not email or not password:
            return "No ADMIN_EMAIL / ADMIN_PASSWORD set, so no Admin account was created"
        existing = self.repo.get_user_by_email(email.strip().lower())
        if existing:
            return f"Admin check: {email} already exists (role {existing.role})"
        self.repo.save_user(User(None, "Admin", "Admin", email.strip().lower(), self.hash_password(password)))
        return f"Admin account created for {email}"

    # Check email + password; ValueError (same message for both mistakes) if wrong
    def login(self, email, password):
        user = self.repo.get_user_by_email(email.strip().lower())
        # Always hash once, so an unknown email takes as long as a wrong password
        stored_hash = user.password_hash if user else self.dummy_hash
        if not self.check_password(password, stored_hash) or user is None:
            raise ValueError("Invalid email or password")
        return self.make_token(user)

    # Forget the token so it cannot be used again
    def logout(self, token):
        self.repo.delete_token(token)

    # The user for a token, or KeyError if the token is unknown or expired
    def get_user_from_token(self, token):
        user = self.repo.get_user_by_token(token)
        if user is None:
            raise KeyError("Please log in")
        return user
