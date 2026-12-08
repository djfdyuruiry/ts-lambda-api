import { ErrorInterceptor, RequestBuilder } from "../../dist/ts-lambda-api"

import { TestBase } from "./TestBase"
import { TestDecoratorErrorInterceptor } from "./test-components/TestDecoratorErrorInterceptor"
import { TestErrorInterceptor } from "./test-components/TestErrorInterceptor"

type TestCase = { controller?: string; endpoint?: string }

describe("ErrorInterceptorTests", () => {
    let test: TestBase

    beforeEach(() => {
        test = new TestBase()
        test.setup()
    })

    describe.each([
        [null],
        [undefined]
    ])("when_invalid_api_error_interceptor_is_passed_to_app_then_throws_an_error(%s)", (invalidErrorInterceptor) => {
        it("throws", () => {
            expect(() => test.app.middlewareRegistry.addErrorInterceptor(invalidErrorInterceptor as ErrorInterceptor))
                .toThrow()
        })
    })

    describe.each([
        [{ controller: "TestController" }] as TestCase[],
        [{ endpoint: "TestController::raiseError" }] as TestCase[]
    ])("when_api_error_interceptor_is_configured_and_it_throws_an_error_then_interceptor_is_invoked", (testCase) => {
        it(`intercepts`, async () => {
            const errorInterceptor = new TestErrorInterceptor(testCase.endpoint, testCase.controller)
            test.app.middlewareRegistry.addErrorInterceptor(errorInterceptor)

            await test.sendRequest(
                RequestBuilder.get("/test/raise-error").build()
            )

            expect(errorInterceptor.wasInvoked).toBeTruthy()
        })
    })

    it("when_api_controller_decorator_error_interceptor_is_present_and_it_throws_an_error_then_interceptor_is_invoked", async () => {
        TestDecoratorErrorInterceptor.wasInvoked = false

        await test.sendRequest(
            RequestBuilder.get("/test/controller-ei-decorator").build()
        )

        expect(TestDecoratorErrorInterceptor.wasInvoked).toBeTruthy()
    })

    it("when_api_endpoint_decorator_error_interceptor_is_present_and_it_throws_an_error_then_interceptor_is_invoked", async () => {
        TestDecoratorErrorInterceptor.wasInvoked = false

        await test.sendRequest(
            RequestBuilder.get("/test/ei-decorator").build()
        )

        expect(TestDecoratorErrorInterceptor.wasInvoked).toBeTruthy()
    })

    it("when_api_error_interceptor_is_configured_and_no_error_is_thrown_then_interceptor_is_not_invoked", async () => {
        const errorInterceptor = new TestErrorInterceptor(null, "TestController")
        test.app.middlewareRegistry.addErrorInterceptor(errorInterceptor)

        await test.sendRequest(
            RequestBuilder.get("/test").build()
        )

        expect(errorInterceptor.wasInvoked).toBe(false)
    })

    it("when_api_error_interceptor_is_invoked_and_no_response_is_returned_by_interceptor_then_original_error_is_returned", async () => {
        test.app.middlewareRegistry.addErrorInterceptor(
            new TestErrorInterceptor("TestController::raiseError")
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test/raise-error").build()
        )

        expect(response.statusCode).toEqual(500)
        expect(response.body).toEqual('{"error":"all I do is throw an error"}')
    })

    it("when_api_error_interceptor_is_invoked_and_response_is_returned_by_interceptor_then_interceptor_response_is_returned", async () => {
        test.app.middlewareRegistry.addErrorInterceptor(
            new TestErrorInterceptor("TestController::raiseError", null, true)
        )

        const response = await test.sendRequest(
            RequestBuilder.get("/test/raise-error").build()
        )

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("interceptor return value")
    })

    describe.each([
        ["/test/raise-error"],
        ["/test/methods/raise-error"]
    ])("when_global_api_error_interceptor_is_invoked_and_error_is_thrown_in_any_endpoint_then_interceptor_is_invoked(%s)", (path) => {
        it("interceptor is invoked", async () => {
            const errorInterceptor = new TestErrorInterceptor("*", null)
            test.app.middlewareRegistry.addErrorInterceptor(errorInterceptor)

            await test.sendRequest(
                RequestBuilder.get(path).build()
            )

            expect(errorInterceptor.wasInvoked).toBeTruthy()
        })
    })
})
