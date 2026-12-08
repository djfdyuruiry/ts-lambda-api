import { RequestBuilder } from "../../dist/ts-lambda-api"

import { TestBase } from "./TestBase"
import { TestAuthFilter } from "./test-components/TestAuthFilter"

class AuthFilterTests extends TestBase {}

describe("AuthFilterTests", () => {
    let test: AuthFilterTests

    beforeEach(() => {
        test = new AuthFilterTests()
        test.setup()
    })

    describe.each([
        [null],
        [undefined]
    ])("when_invalid_api-auth_filter_is_passed_to_app_then_throws_an_error(%s)", (invalidAuthFilter) => {
        it("throws", () => {
            expect(() => test.app.middlewareRegistry.addAuthFilter(invalidAuthFilter as any))
                .toThrow()
        })
    })

    it("when_api_auth_filter_configured_and_request_is_made_then_filter_is_invoked", async () => {
        const authFilter = new TestAuthFilter("luke", "vaderismydad")
        test.app.middlewareRegistry.addAuthFilter(authFilter)

        await test.sendRequest(
            RequestBuilder.get("/test")
                .basicAuth("luke", "vaderismydad")
                .build()
        )

        expect(authFilter.wasInvoked).toBeTruthy()
    })

    it("when_api_auth_filter_configured_and_request_is_made_then_credentials_are_passed_to_filter", async () => {
        const authFilter = new TestAuthFilter("luke", "vaderismydad")
        test.app.middlewareRegistry.addAuthFilter(authFilter)

        await test.sendRequest(
            RequestBuilder.get("/test")
                .basicAuth("luke", "vaderismydad")
                .build()
        )

        expect(authFilter.passedCredentials.username).toEqual("luke")
        expect(authFilter.passedCredentials.password).toEqual("vaderismydad")
    })

    describe.each([
        ["vaderismydad", 200],
        ["whoismydad?", 401]
    ])("when_api_auth_filter_configured_and_credentials_passed_then_valid_endpoint_request_returns_correct_status(%s)", (password, expectedStatus) => {
        it(`returns ${expectedStatus}`, async () => {
            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("luke", "vaderismydad")
            )

            const response = await test.sendRequest(
                RequestBuilder.get("/test")
                    .basicAuth("luke", password)
                    .build()
            )

            expect(response.statusCode).toEqual(expectedStatus)
        })
    })

    it("when_api_auth_filter_configured_and_no_credentials_passed_then_valid_endpoint_request_returns_401_unauthorized", async () => {
        test.app.middlewareRegistry.addAuthFilter(
            new TestAuthFilter("luke", "vaderismydad")
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test")
                .build()
        )

        expect(response.statusCode).toEqual(401)
    })

    it("when_api_auth_filter_configured_then_401_unauthorized_response_contains_www_authenticate_header", async () => {
        test.app.middlewareRegistry.addAuthFilter(
            new TestAuthFilter("luke", "vaderismydad")
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test")
                .build()
        )

        expect(response.headers["www-authenticate"]).toBeDefined()
    })

    it("when_api_auth_filter_configured_then_401_unauthorized_response_contains_basic_www_authenticate_header", async () => {
        test.app.middlewareRegistry.addAuthFilter(
            new TestAuthFilter("luke", "vaderismydad")
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test")
                .build()
        )

        expect(response.headers["www-authenticate"]).toEqual("Basic")
    })

    describe.each([
        ["/test-no-auth"],
        ["/test/no-auth"]
    ])("when_api_auth_filter_configured_and_credentials_not_passed_then_valid_no_auth_endpoint_request_returns_200_ok(%s)", (path) => {
        it("returns 200", async () => {
            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("luke", "vaderismydad")
            )

            const response = await test.sendRequest(
                RequestBuilder.get(path).build()
            )

            expect(response.statusCode).toEqual(200)
        })
    })

    it("when_api_auth_filter_configured_and_filter_throws_error_then_request_returns_500_server_error", async () => {
        test.app.middlewareRegistry.addAuthFilter(
            new TestAuthFilter("luke", "vaderismydad", true)
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test")
                .basicAuth("luke", "vaderismydad")
                .build()
        )

        expect(response.statusCode).toEqual(500)
    })

    it("when_api_auth_filter_configured_and_credentials_passed_then_endpoint_is_passed_current_principal", async () => {
        test.app.middlewareRegistry.addAuthFilter(
            new TestAuthFilter("stoat", "ihavenoideawhatiam")
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test/user-test")
                .basicAuth("stoat", "ihavenoideawhatiam")
                .build()
        )

        expect(response.body).toEqual("stoat")
    })
})
