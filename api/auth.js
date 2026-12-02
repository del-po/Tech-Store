const API_KEY = "621bd916-caa0-46f9-b72c-daed068e1c90";

// მომხმარებლის რეგისტრაცია

export async function registerUser(firstName, lastName, email, password) {
  const response = await fetch(
    "https://shopapi.stepacademy.ge/api/auth/register",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "X-STEP-KEY": API_KEY,
      },

      body: JSON.stringify({
        firstName,
        lastName,
        email,
        password,
      }),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || data.detail || "Registration failed");
  }

  return data;
}

// ავტორიზაცია

export async function loginUser(email, password) {
  const response = await fetch(
    "https://shopapi.stepacademy.ge/api/auth/login",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "X-STEP-KEY": API_KEY,
      },

      body: JSON.stringify({
        email,
        password,
      }),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || data.detail || "Login failed");
  }

  return data;
}

// პაროლის აღდგენა

export async function forgotUserPassword(email) {
  const response = await fetch(
    `https://shopapi.stepacademy.ge/api/auth/forget-password/${encodeURIComponent(email)}`,
    {
      method: "POST",

      headers: {
        "X-STEP-KEY": API_KEY,
      },
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || data.detail || "Reset failed");
  }

  return data;
}

// ვერიფიკაციის კოდის განმეორებითი გაგზავნა

export async function resendEmailVerification(email) {
  const response = await fetch(
    `https://shopapi.stepacademy.ge/api/auth/resend-email-verification/${encodeURIComponent(email)}`,
    {
      method: "POST",

      headers: {
        "X-STEP-KEY": API_KEY,
      },
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || data.detail || "Verification email could not be resent",
    );
  }

  return data;
}

// ვერიფიკაციის კოდის დადასტურება

export async function verifyEmail(email, code) {
  const response = await fetch(
    "https://shopapi.stepacademy.ge/api/auth/verify-email",
    {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",
        "X-STEP-KEY": API_KEY,
      },

      body: JSON.stringify({
        email,
        code,
      }),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || data.detail || "Invalid verification token.",
    );
  }

  return data;
}

// პაროლის შეცვლა

export async function resetPassword(token, password) {
  const response = await fetch(
    "https://shopapi.stepacademy.ge/api/auth/reset-password",
    {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",
        "X-STEP-KEY": API_KEY,
      },

      body: JSON.stringify({
        token,
        password,
      }),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || data.detail || "Password reset failed.");
  }

  return data;
}
