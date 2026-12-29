# मिडलवेयरको क्रम

मिडलवेयरहरू थपिएकै क्रममा चल्छन्। ह्यान्डलर फर्किएपछि नियन्त्रण उल्टो क्रममा तिनैबाट फर्कन्छ। त्यसैले हरेक मिडलवेयरले आफूपछि आउने सबै चरणको **अघि** र **पछि** दुवै समयमा काम गर्न सक्छ।

## उदाहरण {#example}

```go title="main.go"
package main

import (
	"context"
	"fmt"

	"github.com/messaging-go/core"
)

type printer struct {
	name string
}

func (p printer) Process(ctx context.Context, item *string, next func(ctx context.Context, item *string) error) error {
	fmt.Println(p.name, "before")
	err := next(ctx, item)
	fmt.Println(p.name, "after")

	return err
}

func main() {
	processor := core.New[string](func(error) {})

	processor.
		AddMiddleware(printer{name: "A"}).
		AddMiddleware(printer{name: "B"}).
		AddMiddleware(printer{name: "C"})

	processor.Run(func(ctx context.Context, item *string) error {
		fmt.Println("handler")
		processor.Stop() // stop after the first run

		return nil
	})
}
```

```text
A before
B before
C before
handler
C after
B after
A after
```

## इन्टिग्रेसनअघि कि पछि {#around-the-integration}

सबैभन्दा ठूलो फरक इन्टिग्रेसन (जसलाई कन्ज्युमर मिडलवेयर पनि भनिन्छ) को तुलनामा कहाँ राखिन्छ भन्नेले पार्छ:

| | इन्टिग्रेसनअघि | इन्टिग्रेसनपछि |
| --- | --- | --- |
| सन्देश | `nil` | वास्तविक सन्देश |
| सन्देश नहुँदा चल्छ | चल्छ | चल्दैन |
| ह्यान्डलरको त्रुटि देख्छ | इन्टिग्रेसनले अगाडि पठाए मात्र | देख्छ |

## सिफारिस गरिएको क्रम {#recommended-order}

1. **ग्रेसफुल सटडाउन।** यसले आफूपछिका सबै चरणको context रद्द गर्छ, त्यसैले यो सबैभन्दा पहिले आउँछ।
2. **इन्टिग्रेसन**, जसले सन्देश पढ्छ।
3. **असफलता सम्हाल्ने मिडलवेयर**, जस्तै retry र dead letter।
4. **ब्याकअफ।** यो सधैँ इन्टिग्रेसनपछि आउँछ। [कहाँ राख्ने](./backoff.md#placement) हेर्नुहोस्।
5. **तपाईंका आफ्नै मिडलवेयर**, जस्तै लगिङ। ब्याकअफपछि राख्दा तिनले पर्खेको समय नाप्दैनन्।
6. **ह्यान्डलर।** `Run` ले यसलाई सधैँ अन्तिममा थप्छ।
