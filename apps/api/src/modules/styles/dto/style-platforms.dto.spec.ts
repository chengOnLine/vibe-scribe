import { validate } from 'class-validator'
import { CreateStyleDto } from './create-style.dto'
import { UpdateStyleDto } from './update-style.dto'

describe('style platform DTO validation', () => {
  it('rejects null applicablePlatforms on create and update payloads', async () => {
    const createDto = Object.assign(new CreateStyleDto(), {
      name: '小红书开发者图文',
      prompt: '结论先行',
      applicablePlatforms: null,
    })
    const updateDto = Object.assign(new UpdateStyleDto(), {
      applicablePlatforms: null,
    })

    await expect(validate(createDto)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'applicablePlatforms' }),
      ]),
    )
    await expect(validate(updateDto)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: 'applicablePlatforms' }),
      ]),
    )
  })
})
