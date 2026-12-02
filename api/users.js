const API_KEY = "621bd916-caa0-46f9-b72c-daed068e1c90";

const USERS_URL = "https://shopapi.stepacademy.ge/api/users";

// მომხმარებლის API მოთხოვნების გაგზავნა, პასუხების დამუშავება და შეცდომების მართვა

async function usersRequest(path = "", { method = "GET", body } = {}) {
  const accessToken = localStorage.getItem("accessToken");

  if (!accessToken) {
    throw new Error("Please sign in first.");
  }

  const headers = {
    Accept: "application/json",
    "X-STEP-KEY": API_KEY,
    Authorization: `Bearer ${accessToken}`,
  };

  const options = {
    method,
    headers,
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${USERS_URL}${path}`, options);

  const text = await response.text();

  let data = null;

  if (text.trim()) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const fallback =
      response.status === 401
        ? "Authentication failed. Please sign in again."
        : response.status === 403
          ? "You do not have permission to perform this action."
          : `User request failed (${response.status}).`;

    const message =
      typeof data === "string"
        ? data
        : data?.detail || data?.message || data?.title;

    const error = new Error(message || fallback);

    error.status = response.status;
    error.errors = data?.errors || {};

    throw error;
  }

  return data;
}

// ავტორიზებული მომხმარებლის პროფილის მონაცემების მიღება სერვერიდან

export async function getCurrentUser() {
  return usersRequest("/me");
}

// მომხმარებლის პროფილის მონაცემების განახლება სერვერზე

export async function updateUser({
  firstName,
  lastName,
  email,
  phoneNumber,
  address,
  pictureUrl,
  dateOfBirth,
}) {
  return usersRequest("", {
    method: "PUT",
    body: {
      firstName,
      lastName,
      email,
      phoneNumber,
      address,
      pictureUrl,
      dateOfBirth,
    },
  });
}

// ავტორიზებული მომხმარებლის პაროლის შეცვლა

export async function changePassword(currentPassword, newPassword) {
  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    !currentPassword ||
    !newPassword
  ) {
    throw new Error("Current and new passwords are required.");
  }

  return usersRequest("/change-password", {
    method: "PUT",
    body: {
      currentPassword,
      newPassword,
    },
  });
}

// ავტორიზებული მომხმარებლის პროფილის წაშლა

export async function deleteProfile() {
  return usersRequest("/delete-profile", {
    method: "DELETE",
  });
}

// მომხმარებლის შეკვეთის გაფორმება

export async function checkout() {
  return usersRequest("/checkout", {
    method: "POST",
  });
}
