import { RequestBuilder } from "../../dist/ts-lambda-api"

import { TestBase } from "./TestBase"
import { TestAuthFilter } from "./test-components/TestAuthFilter"
import { TestAuthorizer } from "./test-components/TestAuthorizer"

class AuthorizerTests extends TestBase {}

describe("AuthorizerTests", () => {
    let test: AuthorizerTests

    beforeEach(() => {
        test = new AuthorizerTests()
        test.setup()
    })

    describe.each([
        [null],
        [undefined]
    ])("when_invalid_api_authorizer_is_passed_to_app_then_throws_an_error(%s)", (invalidAuthorizer) => {
        it("throws", () => {
            expect(() => test.app.middlewareRegistry.addAuthorizer(invalidAuthorizer as any))
                .toThrow()
        })
    })

    it("when_api_authorizer_configured_and_no_roles_declared_then_unprotected_resource_returns_200_ok", async () => {
        test.app.middlewareRegistry.addAuthorizer(new TestAuthorizer())

        const response = await test.sendRequest(
            RequestBuilder.get("/test")
                .build()
        )

        expect(response.statusCode).toEqual(200)
    })

    describe.each([
        ["/test/restricted"],
        ["/test-restricted"]
    ])("when_api_authorizer_not_configured_and_roles_declared_then_protected_resource_returns_500_server_error(%s)", (path) => {
        it("returns 500", async () => {
            const response = await test.sendRequest(
                RequestBuilder.get(path)
                    .build()
            )

            expect(response.statusCode).toEqual(500)
        })
    })

    describe.each([
        [{ path: "/test/restricted", userRoles: ["SPECIAL_USER"] }],
        [{ path: "/test-restricted", userRoles: ["SPECIAL_USER"] }],
        [{ path: "/test-restricted", userRoles: ["SUPER_SPECIAL_USER"] }]
    ])("when_api_authorizer_configured_with_roles_declared_and_user_is_authorized_then_valid_request_returns_200_ok", (testCase) => {
        it(`returns 200 for ${testCase.path}`, async () => {
            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("stoat", "ihavenoideawhatiam", false, testCase.userRoles)
            )
            test.app.middlewareRegistry.addAuthorizer(new TestAuthorizer())

            const response = await test.sendRequest(
                RequestBuilder.get(testCase.path)
                    .basicAuth("stoat", "ihavenoideawhatiam")
                    .build()
            )

            expect(response.statusCode).toEqual(200)
        })
    })

    describe.each([
        [{ path: "/test/restricted", userRoles: ["SPECIAL_USER"] }],
        [{ path: "/test-restricted", userRoles: ["SPECIAL_USER"] }],
        [{ path: "/test-restricted", userRoles: ["SUPER_SPECIAL_USER"] }]
    ])("when_api_authorizer_configured_with_roles_declared_and_user_is_authorized_and_authorizer_throws_error_then_valid_request_returns_500_server_error", (testCase) => {
        it(`returns 500 for ${testCase.path}`, async () => {
            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("stoat", "ihavenoideawhatiam", false, testCase.userRoles)
            )
            test.app.middlewareRegistry.addAuthorizer(new TestAuthorizer(true))

            const response = await test.sendRequest(
                RequestBuilder.get(testCase.path)
                    .basicAuth("stoat", "ihavenoideawhatiam")
                    .build()
            )

            expect(response.statusCode).toEqual(500)
        })
    })

    describe.each([
        ["/test/restricted"],
        ["/test-restricted"]
    ])("when_api_authorizer_configured_with_roles_declared_and_user_is_not_authorized_then_valid_request_returns_403_forbidden(%s)", (path) => {
        it("returns 403", async () => {
            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("stoat", "ihavenoideawhatiam", false, ["ANOTHER_THING"])
            )
            test.app.middlewareRegistry.addAuthorizer(new TestAuthorizer())

            const response = await test.sendRequest(
                RequestBuilder.get(path)
                    .basicAuth("stoat", "ihavenoideawhatiam")
                    .build()
            )

            expect(response.statusCode).toEqual(403)
        })
    })

    describe.each([
        ["/test/restricted"],
        ["/test-restricted"]
    ])("when_api_authorizer_configured_and_role_declared_then_principle_and_role_are_passed_to_authorizer(%s)", (path) => {
        it("passes principal and role", async () => {
            const authorizer = new TestAuthorizer()

            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("stoat", "ihavenoideawhatiam")
            )
            test.app.middlewareRegistry.addAuthorizer(authorizer)

            await test.sendRequest(
                RequestBuilder.get(path)
                    .basicAuth("stoat", "ihavenoideawhatiam")
                    .build()
            )

            expect(authorizer.principalPassed.name).toEqual("stoat")
            expect(authorizer.rolePassed).toEqual("SPECIAL_USER")
        })
    })

    describe.each([
        ["/test-no-auth"],
        ["/test/no-auth"]
    ])("when_api_authorizer_configured_then_valid_no_auth_endpoint_request_does_not_invoke_authorizer_and_responds_with_200_ok(%s)", (path) => {
        it("does not invoke authorizer", async () => {
            const authorizer = new TestAuthorizer()

            test.app.middlewareRegistry.addAuthFilter(
                new TestAuthFilter("stoat", "ihavenoideawhatiam")
            )
            test.app.middlewareRegistry.addAuthorizer(authorizer)

            const response = await test.sendRequest(
                RequestBuilder.get(path).build()
            )

            expect(authorizer.wasInvoked).toBe(false)
            expect(response.statusCode).toEqual(200)
        })
    })
})
