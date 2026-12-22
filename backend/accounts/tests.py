import json

import jwt
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.test import TestCase

from .models import POSUser, StoreBranch


class StaffLoginTests(TestCase):
    def setUp(self):
        self.store = StoreBranch.objects.create(
            name="Central",
            location="Town",
            phone="555-0100",
        )
        self.user = POSUser.objects.create(
            full_name="Casey Cashier",
            username="casey",
            email="casey@example.com",
            phone="555-0101",
            occupation=POSUser.Occupation.CASHIER,
            store=self.store,
            password_hash=make_password("ValidPassword123!"),
        )

    def test_staff_login_returns_occupation_and_store(self):
        response = self.client.post(
            "/api/accounts/login/",
            data=json.dumps(
                {"email": self.user.email, "password": "ValidPassword123!"}
            ),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        user_data = response.json()["user"]
        self.assertEqual(user_data["accountType"], "staff")
        self.assertEqual(user_data["occupation"], "CASHIER")
        self.assertEqual(user_data["storeId"], self.store.id)

    def test_staff_login_rejects_invalid_password(self):
        response = self.client.post(
            "/api/accounts/login/",
            data=json.dumps({"email": self.user.email, "password": "wrong"}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 401)


class StaffPermissionTests(TestCase):
    def request_as(self, occupation, method, path, body=None):
        token = jwt.encode(
            {
                "userId": "staff-1",
                "email": "staff@example.com",
                "role": occupation,
                "accountType": "staff",
                "occupation": occupation,
            },
            settings.JWT_SECRET,
            algorithm="HS256",
        )
        headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
        if method == "POST":
            return self.client.post(
                path,
                data=json.dumps(body or {}),
                content_type="application/json",
                **headers,
            )
        return self.client.get(path, **headers)

    def test_cashier_can_read_products_but_cannot_create_them(self):
        read_response = self.request_as("CASHIER", "GET", "/api/products/")
        write_response = self.request_as("CASHIER", "POST", "/api/products/")

        self.assertEqual(read_response.status_code, 200)
        self.assertEqual(write_response.status_code, 403)

    def test_stockkeeper_can_manage_products_but_not_stores(self):
        read_response = self.request_as("STOCKKEEPER", "GET", "/api/products/")
        invalid_create_response = self.request_as(
            "STOCKKEEPER", "POST", "/api/products/"
        )
        store_write_response = self.request_as(
            "STOCKKEEPER",
            "POST",
            "/api/stores/",
            {"name": "North", "location": "Town", "phone": "555-0102"},
        )

        self.assertEqual(read_response.status_code, 200)
        self.assertEqual(invalid_create_response.status_code, 400)
        self.assertEqual(store_write_response.status_code, 403)

    def test_manager_can_read_stores_but_cannot_access_inventory(self):
        store_read_response = self.request_as("MANAGER", "GET", "/api/stores/")
        inventory_read_response = self.request_as(
            "MANAGER", "GET", "/api/products/"
        )

        self.assertEqual(store_read_response.status_code, 200)
        self.assertEqual(inventory_read_response.status_code, 403)

    def test_staff_can_read_company_branding(self):
        response = self.request_as("CASHIER", "GET", "/api/company-profile/")

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["profile"])
